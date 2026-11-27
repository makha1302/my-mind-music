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
