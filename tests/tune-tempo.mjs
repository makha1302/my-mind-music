// สคริปต์จูนตัวหา BPM (ไม่ใช่เทส): ลองตั้งค่าหลายแบบกับเสียงฮัมสังเคราะห์หลายสิบคลิป แล้วนับว่าแบบไหนตรงบ่อยสุด
// รัน: node tests/tune-tempo.mjs
// ข้อควรระวัง: เสียงสังเคราะห์ง่ายกว่าเสียงจริง ใช้จูนคร่าวๆ เท่านั้น ค่าจริงต้องดูจากห้องทดลอง #/lab
import { extractFeatures } from '../src/lib/analysis/features.js'
import { detectTempo } from '../src/lib/analysis/tempo.js'
import { makeMelody, renderHum, seededRandom } from './helpers/synthHum.js'

const VARIANTS = {
  'ตั้งต้น': {},
  'dotted off': { dottedCheck: 0 },
  'dotted 0.8': { dottedCheck: 0.8 },
  'dotted 0.9': { dottedCheck: 0.9 },
  'dotted 1.0': { dottedCheck: 1.0 },
  'half 0.5': { weights: [[1, 1], [2, 0.5], [4, 0.3], [0.5, 0.5]] },
}

const clips = []
let seed = 100
for (const bpm of [66, 72, 80, 88, 96, 104, 112, 120, 128, 136, 144, 152]) {
  for (let i = 0; i < 4; i++) {
    const random = seededRandom(seed++)
    const tonicMidi = 52 + Math.floor(random() * 12)
    const notes = makeMelody({ tonicMidi, mode: random() < 0.5 ? 'major' : 'minor', bars: 10, random })
    const samples = renderHum(notes, { bpm, random })
    clips.push({ bpm, features: extractFeatures(samples, 44100) })
  }
}

for (const [name, options] of Object.entries(VARIANTS)) {
  const tally = { exact: 0, octave: 0, wrong: 0 }
  const misses = []
  for (const clip of clips) {
    const found = detectTempo(clip.features, options).bpm
    if (Math.abs(found - clip.bpm) <= 3) tally.exact++
    else if (Math.abs(found * 2 - clip.bpm) <= 3 || Math.abs(found / 2 - clip.bpm) <= 3) tally.octave++
    else {
      tally.wrong++
      misses.push(`${clip.bpm}→${found}`)
    }
  }
  console.log(name.padEnd(20), JSON.stringify(tally), misses.slice(0, 8).join(' '))
}
