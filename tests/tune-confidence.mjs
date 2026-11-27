// สคริปต์ดูค่า "ความมั่นใจ" ของตัววิเคราะห์ (ไม่ใช่เทส): ตอนตอบถูก vs ตอนตอบผิด ค่าต่างกันแค่ไหน
// ใช้ตั้งเกณฑ์ว่าเมื่อไหร่ควรบอกผู้ใช้ว่า "ไม่ค่อยแน่ใจ ลองเช็กอีกที"
// รัน: node tests/tune-confidence.mjs
import { analyzeSamples } from '../src/lib/analysis/analyze.js'
import { formatKey } from '../src/lib/music/notes.js'
import { makeMelody, renderHum, seededRandom } from './helpers/synthHum.js'

const tempo = { right: [], octave: [], wrong: [] }
const key = { right: [], wrong: [] }
let seed = 900
for (let i = 0; i < 60; i++) {
  const random = seededRandom(seed++)
  const tonic = Math.floor(random() * 12)
  const mode = random() < 0.5 ? 'major' : 'minor'
  const bpm = Math.round(66 + random() * 90)
  // คลิปสั้น-ยาวปนกัน (ไอเดียจริงบางทีแค่ไม่กี่วินาที)
  const bars = 2 + Math.floor(random() * 9)
  const notes = makeMelody({ tonicMidi: 48 + tonic, mode, bars, random })
  const result = analyzeSamples(renderHum(notes, { bpm, random, detuneCents: (random() - 0.5) * 50 }), 44100)
  if (result.bpm != null) {
    const t = Math.abs(result.bpm - bpm) <= 3 ? 'right' : Math.abs(result.bpm * 2 - bpm) <= 3 || Math.abs(result.bpm / 2 - bpm) <= 3 ? 'octave' : 'wrong'
    tempo[t].push(result.bpmConfidence)
  }
  if (result.key) key[result.key === formatKey({ tonic, mode }) ? 'right' : 'wrong'].push(result.keyConfidence)
}

const describe = (values) => {
  if (!values.length) return '—'
  const sorted = [...values].sort((a, b) => a - b)
  const at = (p) => sorted[Math.floor(p * (sorted.length - 1))].toFixed(2)
  return `n=${values.length} min ${at(0)} p25 ${at(0.25)} median ${at(0.5)} p75 ${at(0.75)}`
}
for (const [name, groups] of Object.entries({ tempo, key })) {
  for (const [group, values] of Object.entries(groups)) console.log(name.padEnd(6), group.padEnd(7), describe(values))
}
