import assert from 'node:assert/strict'
import { test } from 'node:test'
import { analyzeSamples } from '../src/lib/analysis/analyze.js'
import { makeMelody, renderHum, seededRandom } from './helpers/synthHum.js'

// ตัวอย่างที่รู้คำตอบอยู่แล้ว (ตัวอย่างแรกตรงกับที่ SPEC ยกมา: 128 BPM, A minor)
const CASES = [
  { name: 'A minor 128 BPM', tonicMidi: 57, mode: 'minor', key: 'A minor', bpm: 128, seed: 1 },
  { name: 'C major 90 BPM', tonicMidi: 60, mode: 'major', key: 'C major', bpm: 90, seed: 2 },
  { name: 'G major 100 BPM ร้องเพี้ยนต่ำ 35 cent', tonicMidi: 55, mode: 'major', key: 'G major', bpm: 100, seed: 3, detuneCents: -35 },
  { name: 'E minor 76 BPM', tonicMidi: 52, mode: 'minor', key: 'E minor', bpm: 76, seed: 4 },
  { name: 'Bb major 140 BPM', tonicMidi: 58, mode: 'major', key: 'Bb major', bpm: 140, seed: 5 },
  { name: 'F# minor 110 BPM', tonicMidi: 54, mode: 'minor', key: 'F# minor', bpm: 110, seed: 6 },
]

// เกณฑ์เดียวกับห้องทดลอง: ห่างไม่เกิน 3 = ตรง, ครึ่ง/สองเท่า = ใช้ได้ (กดปุ่มเดียวแก้)
function tempoGrade(found, truth) {
  if (Math.abs(found - truth) <= 3) return 'exact'
  if (Math.abs(found * 2 - truth) <= 3 || Math.abs(found / 2 - truth) <= 3) return 'octave'
  return 'wrong'
}

for (const c of CASES) {
  test(c.name, () => {
    const random = seededRandom(c.seed)
    const notes = makeMelody({ tonicMidi: c.tonicMidi, mode: c.mode, bars: 10, random })
    const samples = renderHum(notes, { bpm: c.bpm, detuneCents: c.detuneCents ?? 0, random })
    const result = analyzeSamples(samples, 44100)
    console.log(`  ${c.name} → ${result.bpm} BPM ${JSON.stringify(result.bpmCandidates)} · ${result.key} (${result.keyCandidates.slice(0, 3).join(', ')}) · ${result.elapsedMs}ms`)
    assert.equal(result.key, c.key)
    assert.notEqual(tempoGrade(result.bpm, c.bpm), 'wrong', `ได้ ${result.bpm} BPM แต่ควรเป็น ${c.bpm}`)
  })
}

test('เงียบหรือเสียงซ่าอย่างเดียว ไม่เดามั่ว', () => {
  const random = seededRandom(9)
  const noise = new Float32Array(44100 * 6).map(() => 0.01 * (random() * 2 - 1))
  const result = analyzeSamples(noise, 44100)
  assert.equal(result.key, null)
})

// เทียบลำดับโน้ตที่แกะได้กับโน้ตที่สร้างจริง ด้วย "ลำดับร่วมที่ยาวที่สุด" (LCS)
// ได้ร้อยละของโน้ตจริงที่แกะออกมาถูกและเรียงถูก (โน้ตเกิน/ขาดบ้างไม่เป็นไร)
function orderedMatch(truth, found) {
  const dp = Array.from({ length: truth.length + 1 }, () => new Array(found.length + 1).fill(0))
  for (let i = 1; i <= truth.length; i++) {
    for (let j = 1; j <= found.length; j++) {
      dp[i][j] = truth[i - 1] === found[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1])
    }
  }
  return dp[truth.length][found.length] / truth.length
}

test('แกะโน้ตทำนองจากเสียงฮัม: ได้โน้ตถูกและเรียงถูกเกือบทั้งหมด', () => {
  for (const [seed, bpm, tonicMidi, mode, detuneCents] of [
    [11, 100, 57, 'minor', 0],
    [12, 128, 60, 'major', -30],
    [13, 80, 52, 'minor', 20],
  ]) {
    const random = seededRandom(seed)
    const notes = makeMelody({ tonicMidi, mode, bars: 6, random })
    const result = analyzeSamples(renderHum(notes, { bpm, random, detuneCents }), 44100)
    const truth = notes.map((n) => n.midi)
    const found = result.melody.map((n) => n.midi)
    const score = orderedMatch(truth, found)
    console.log(`  ทำนอง seed ${seed}: จริง ${truth.length} โน้ต แกะได้ ${found.length} ตรง ${(score * 100).toFixed(0)}%`)
    assert.ok(score >= 0.85, `ตรงแค่ ${(score * 100).toFixed(0)}%`)
    assert.ok(found.length <= truth.length * 1.3, 'ไม่ควรมีโน้ตเกินมาเยอะ')
  }
})

test('ครบวงจร: ฮัมไล่โน้ตในคอร์ด Am F C G → แอปฟังเอง แล้วแนะนำ Am F C G', async () => {
  const { suggestChords } = await import('../src/lib/music/harmonize.js')
  const bars = [
    [57, 60, 64, 60],
    [53, 57, 60, 57],
    [60, 64, 67, 64],
    [55, 59, 62, 59],
  ]
  // วน 2 รอบ (8 ห้อง) ห้องละ 4 จังหวะ
  const notes = [...bars, ...bars].flatMap((chord, bar) => chord.map((midi, beat) => ({ midi, startBeat: bar * 4 + beat, beats: 1 })))
  const random = seededRandom(21)
  const result = analyzeSamples(renderHum(notes, { bpm: 100, random }), 44100)
  const chords = suggestChords(result.melody, result.key, result.bpm).map((c) => c.name)
  console.log(`  ${result.bpm} BPM · ${result.key} → ${chords.join(' | ')}`)
  assert.deepEqual(chords, ['Am', 'F', 'C', 'G', 'Am', 'F', 'C', 'G'])
})
