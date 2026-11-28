import { TUNING } from './guitar.js'
import { mod12 } from './notes.js'

// หาท่ากีตาร์ที่ "จับได้จริง" สำหรับชุดโน้ตที่ต้องการ (SPEC ฟีเจอร์ทีหลัง: เปียโน → กีตาร์)
// ไล่ทุกช่วงบนคอกีตาร์ (ทีละ 4 ช่อง) ลองทุกทางว่าแต่ละสายจะไม่ดีด / สายเปิด / กดช่องไหน
// ตัดทิ้งทันทีถ้าโน้ตที่ได้ไม่อยู่ในชุด (เลยเร็ว ไม่ต้องลองครบหลายแสนแบบ)
// แล้วเลือกท่าที่: มีโน้ตครบ, เบสถูก, นิ้วไม่เกิน 4, ห่างไม่เกิน 4 ช่อง, ไม่ปิดสายกลางๆ เยอะ, อยู่ช่องต่ำ

const MAX_START = 12
const SPAN = 4 // ช่องที่มือคลุมได้ (เช่นช่อง 5–8)

// นิ้วที่ต้องใช้: ช่องต่ำสุดที่กดหลายสายนับเป็นนิ้วเดียว (ทาบ)
function fingersNeeded(voicing) {
  const pressed = voicing.filter((fret) => fret > 0)
  if (pressed.length === 0) return 0
  const lowest = Math.min(...pressed)
  const atLowest = pressed.filter((fret) => fret === lowest).length
  return pressed.length - (atLowest > 1 ? atLowest - 1 : 0)
}

// สายที่ไม่ดีดแต่อยู่ระหว่างสายที่ดีด (ต้องเอานิ้วไปแตะปิดเสียง จับยาก)
function innerMutes(voicing) {
  const sounding = voicing.map((fret, i) => (fret >= 0 ? i : -1)).filter((i) => i >= 0)
  if (sounding.length < 2) return 0
  let count = 0
  for (let i = sounding[0]; i <= sounding[sounding.length - 1]; i++) if (voicing[i] < 0) count++
  return count
}

function score(voicing) {
  const pressed = voicing.filter((fret) => fret > 0)
  const position = pressed.length ? Math.min(...pressed) : 0
  const sounding = voicing.filter((fret) => fret >= 0).length
  return position * 0.3 + fingersNeeded(voicing) * 0.5 + innerMutes(voicing) * 2 - sounding * 0.35
}

// tones = Set ของ pitch class ที่ต้องมีครบ, bass = pitch class ที่ต้องเป็นโน้ตต่ำสุด (null = อะไรก็ได้)
// คืนท่าที่ดีที่สุดไม่เกิน limit ท่า เรียงจากจับง่ายสุด
export function findVoicings(tones, bass = null, { limit = 6 } = {}) {
  const target = new Set([...tones].map(mod12))
  if (target.size === 0) return []
  const minSounding = Math.min(6, Math.max(3, target.size))
  const found = new Map()

  for (let start = 1; start <= MAX_START; start++) {
    const options = [-1, 0]
    for (let fret = start; fret < start + SPAN; fret++) options.push(fret)
    const voicing = new Array(6)

    const search = (string) => {
      if (string === 6) {
        const sounding = voicing.filter((fret) => fret >= 0)
        if (sounding.length < minSounding) return
        const pcs = new Set()
        let lowestMidi = Infinity
        voicing.forEach((fret, i) => {
          if (fret < 0) return
          const midi = TUNING[i] + fret
          pcs.add(mod12(midi))
          lowestMidi = Math.min(lowestMidi, midi)
        })
        if (pcs.size !== target.size) return
        if (bass != null && mod12(lowestMidi) !== mod12(bass)) return
        if (fingersNeeded(voicing) > 4 || innerMutes(voicing) > 1) return
        const key = voicing.join(',')
        if (!found.has(key)) found.set(key, [...voicing])
        return
      }
      for (const fret of options) {
        if (fret >= 0 && !target.has(mod12(TUNING[string] + fret))) continue
        voicing[string] = fret
        search(string + 1)
      }
    }
    search(0)
  }

  return [...found.values()].sort((a, b) => score(a) - score(b)).slice(0, limit)
}
