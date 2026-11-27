import { formatChordName } from './chordNames.js'
import { mod12, parseKey } from './notes.js'

// แนะนำคอร์ดจากทำนองที่ฮัม (จุดตั้งต้นให้ไปลองบนกีตาร์ ไม่ใช่คำตอบเดียว)
// 1. แบ่งทำนองเป็นห้อง (4 จังหวะตาม BPM ถ้ารู้ ไม่งั้นทีละ 2 วินาที)
// 2. แต่ละห้องนับว่าโน้ตไหนร้องนานแค่ไหน
// 3. ให้คะแนนคอร์ดในคีย์ (I ii iii IV V vi / i III iv v VI VII + V แบบเมเจอร์ในคีย์ไมเนอร์)
//    โน้ตในคอร์ด +, โน้ตที่เป็นรากของคอร์ด + อีกนิด, โน้ตนอกคอร์ด −, คอร์ดที่ใช้บ่อย (I IV V vi) ได้เปรียบนิดหน่อย
// 4. เลือกทั้งเพลงทีเดียว (dynamic programming) ให้ทางเดินคอร์ดลื่น: V→I, IV→V ฯลฯ ได้โบนัส เปลี่ยนคอร์ดได้ทุกห้อง

// [ระยะจากโน้ตหลักของคีย์, ชนิดคอร์ด, ความนิยม]
const DIATONIC = {
  major: [
    [0, '', 0.6],
    [2, 'm', 0.2],
    [4, 'm', 0.1],
    [5, '', 0.5],
    [7, '', 0.5],
    [9, 'm', 0.4],
  ],
  minor: [
    [0, 'm', 0.6],
    [3, '', 0.4],
    [5, 'm', 0.4],
    [7, 'm', 0.2],
    [7, '', 0.35], // V เมเจอร์ (ไมเนอร์ฮาร์โมนิก) ฟังจบเพลงชัดกว่า
    [8, '', 0.45],
    [10, '', 0.45],
  ],
}
const TRIAD = { '': [0, 4, 7], m: [0, 3, 7] }

// โบนัสการเดินคอร์ด (ระยะรากจากคอร์ดก่อน → คอร์ดถัดไป) ขึ้นคู่ 4 (V→I, I→IV, ii→V) เป็นการเดินที่ฟังลื่นที่สุด
// (โบนัสพวกนี้เล็กกว่าผลจากโน้ตที่ร้องจริง ใช้ตัดสินแค่ตอนก้ำกึ่ง)
const MOVE_BONUS = { 5: 0.2, 7: 0.1, 0: 0.03, 2: 0.03, 10: 0.03 }

function chordsInKey(key) {
  return DIATONIC[key.mode].map(([degree, suffix, popularity]) => {
    const root = mod12(key.tonic + degree)
    return { root, suffix, popularity, tones: new Set(TRIAD[suffix].map((t) => mod12(root + t))), name: formatChordName({ root, suffix }) }
  })
}

// โน้ตแต่ละ pitch class ร้องนานกี่วินาทีในช่วง [from, to)
function weightsBetween(melody, from, to) {
  const weights = new Array(12).fill(0)
  for (const note of melody) {
    const overlap = Math.min(note.start + note.duration, to) - Math.max(note.start, from)
    if (overlap > 0) weights[mod12(note.midi)] += overlap
  }
  return weights
}

function fitScore(chord, weights) {
  const total = weights.reduce((a, b) => a + b, 0)
  if (total === 0) return 0
  let score = 0
  weights.forEach((weight, pc) => {
    if (chord.tones.has(pc)) score += weight * (pc === chord.root ? 1.3 : 1)
    else score -= weight
  })
  return score / total + chord.popularity * 0.15
}

// melody = [{ midi, start, duration }], keyText = "A minor", bpm (ไม่รู้ = null)
// คืน [{ name, root, suffix, start, end }] ห้องละคอร์ด (ห้องว่างใช้คอร์ดเดิมต่อ) หรือ [] ถ้าข้อมูลไม่พอ
export function suggestChords(melody, keyText, bpm) {
  const key = parseKey(keyText)
  if (!key || !melody?.length) return []
  const chords = chordsInKey(key)
  const barSeconds = bpm ? (60 / bpm) * 4 : 2
  const start = melody[0].start
  const end = Math.max(...melody.map((n) => n.start + n.duration))
  const bars = []
  for (let t = start; t < end - barSeconds * 0.25; t += barSeconds) bars.push({ from: t, to: t + barSeconds, weights: weightsBetween(melody, t, t + barSeconds) })
  if (bars.length === 0) return []

  // dynamic programming: best[i][c] = คะแนนดีสุดถ้าห้อง i ใช้คอร์ด c
  const best = bars.map(() => chords.map(() => ({ score: -Infinity, from: -1 })))
  bars.forEach((bar, i) => {
    chords.forEach((chord, c) => {
      const fit = fitScore(chord, bar.weights)
      if (i === 0) {
        // เริ่มเพลงด้วยคอร์ดหลักของคีย์ได้เปรียบ
        best[0][c] = { score: fit + (chord.root === key.tonic ? 0.1 : 0), from: -1 }
        return
      }
      chords.forEach((previous, p) => {
        const move = MOVE_BONUS[mod12(chord.root - previous.root)] ?? 0
        const score = best[i - 1][p].score + fit + move
        if (score > best[i][c].score) best[i][c] = { score, from: p }
      })
    })
  })

  let c = best[best.length - 1].reduce((bestIndex, entry, index, all) => (entry.score > all[bestIndex].score ? index : bestIndex), 0)
  const picked = []
  for (let i = bars.length - 1; i >= 0; i--) {
    picked[i] = chords[c]
    c = best[i][c].from
  }
  return picked.map((chord, i) => ({ name: chord.name, root: chord.root, suffix: chord.suffix, start: bars[i].from, end: bars[i].to }))
}
