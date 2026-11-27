import { TUNING } from './guitar.js'

// ทำนอง → แท็บกีตาร์ (TAB): โน้ตแต่ละตัวกดสายไหนช่องไหน
// โน้ตเดียวกันเล่นได้หลายที่บนคอกีตาร์ (เช่น E4 = สาย 1 ช่อง 0 หรือสาย 2 ช่อง 5 หรือสาย 3 ช่อง 9)
// เลือกทั้งเพลงทีเดียวด้วย dynamic programming ให้ "มือขยับน้อยที่สุด" และชอบช่องต่ำๆ (จับง่าย มีสายเปิด)
// เหมือนหาเส้นทางเดินที่เดินน้อยที่สุด แทนที่จะเลือกทางที่ดีที่สุดทีละก้าว

const MAX_TAB_FRET = 15
// สาย: index 0 = E ต่ำ (สาย 6) ... 5 = e สูง (สาย 1) ตาม TUNING
const STRING_LABELS = ['E', 'A', 'D', 'G', 'B', 'e']

function positionsFor(midi) {
  const options = []
  TUNING.forEach((open, string) => {
    const fret = midi - open
    if (fret >= 0 && fret <= MAX_TAB_FRET) options.push({ string, fret })
  })
  return options
}

// ค่าที่จับยาก: ช่องสูงเสียนิดหน่อย, สายเปิดได้โบนัส (ไม่ต้องกด)
const placeCost = ({ fret }) => (fret === 0 ? 0 : 0.15 * fret)
// ขยับมือ: ระยะช่องที่ต้องเลื่อน (สายเปิดไม่ต้องย้ายมือ) + ข้ามสายไกลเสียเล็กน้อย
function moveCost(a, b) {
  const handMove = a.fret === 0 || b.fret === 0 ? 0 : Math.abs(a.fret - b.fret)
  return handMove + 0.3 * Math.abs(a.string - b.string)
}

// midis = [57, 60, 64, ...] คืน [{ midi, string, fret } | { midi, string: null }] (null = เล่นบนกีตาร์จูนมาตรฐานไม่ได้)
export function melodyToTab(midis) {
  const steps = midis.map((midi) => ({ midi, options: positionsFor(midi) }))
  const playable = steps.filter((step) => step.options.length)
  if (playable.length === 0) return midis.map((midi) => ({ midi, string: null, fret: null }))

  // best[i][k] = ค่าน้อยสุดที่ไปถึงตัวเลือก k ของโน้ตที่ i, from = มาจากตัวเลือกไหนของโน้ตก่อนหน้า
  const best = []
  playable.forEach((step, i) => {
    best[i] = step.options.map((option) => {
      if (i === 0) return { cost: placeCost(option), from: -1 }
      let min = Infinity
      let from = 0
      best[i - 1].forEach((previous, j) => {
        const cost = previous.cost + moveCost(playable[i - 1].options[j], option)
        if (cost < min) {
          min = cost
          from = j
        }
      })
      return { cost: min + placeCost(option), from }
    })
  })

  // ย้อนจากโน้ตตัวสุดท้ายกลับมาหาเส้นทางที่ดีที่สุด
  const chosen = new Array(playable.length)
  let k = best[best.length - 1].reduce((bestIndex, entry, index, all) => (entry.cost < all[bestIndex].cost ? index : bestIndex), 0)
  for (let i = playable.length - 1; i >= 0; i--) {
    chosen[i] = playable[i].options[k]
    k = best[i][k].from
  }

  let next = 0
  return steps.map((step) => (step.options.length ? { midi: step.midi, ...chosen[next++] } : { midi: step.midi, string: null, fret: null }))
}

// แท็บเป็นข้อความ 6 บรรทัด (สายเสียงสูงอยู่บน แบบแท็บทั่วไป)
// e|-----0--3-|
// B|--1-------|
export function formatTab(tab) {
  const lines = STRING_LABELS.map((label) => `${label}|-`)
  for (const note of tab) {
    if (note.string == null) continue
    const text = String(note.fret)
    lines.forEach((_, string) => {
      lines[string] += (string === note.string ? text : '-'.repeat(text.length)) + '--'
    })
  }
  return lines.map((line) => `${line}|`).reverse().join('\n')
}
