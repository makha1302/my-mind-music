import './helpers/browserEnv.js'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nameChord } from '../src/lib/music/chordNames.js'
import { getChordInstrument, onChordInstrumentChange, setChordInstrument } from '../src/lib/music/chordSound.js'
import { voicingToMidi } from '../src/lib/music/guitar.js'
import { mod12 } from '../src/lib/music/notes.js'
import { pianoSamples } from '../src/lib/music/pianoSound.js'
import { findVoicings } from '../src/lib/music/voicingSearch.js'

// เปียโน → กีตาร์ และเสียงเปียโนจำลอง

test('เสียงเปียโนจำลอง: ไม่มีค่าเพี้ยน ดังสุดไม่เกิน 1 และค่อยๆ เบาลง', () => {
  for (const midi of [36, 60, 84]) {
    const samples = pianoSamples(44100, midi)
    assert.ok(samples.every(Number.isFinite), `โน้ต ${midi} มี NaN`)
    const peak = samples.reduce((max, v) => Math.max(max, Math.abs(v)), 0)
    assert.ok(peak <= 1.0001 && peak > 0.5)
    const energy = (from, to) => samples.slice(from, to).reduce((sum, v) => sum + v * v, 0)
    assert.ok(energy(2000, 6000) > energy(80000, 84000) * 2, `โน้ต ${midi} ไม่เบาลง`)
  }
})

test('เลือกเสียงฟังคอร์ด: ค่าเริ่มต้นกีตาร์ เปลี่ยนแล้วจำไว้และแจ้งปุ่มอื่น', () => {
  localStorage.clear()
  assert.equal(getChordInstrument(), 'guitar')
  const heard = []
  const stop = onChordInstrumentChange((value) => heard.push(value))
  setChordInstrument('piano')
  assert.equal(getChordInstrument(), 'piano')
  stop()
  setChordInstrument('guitar')
  assert.deepEqual(heard, ['piano'])
})

test('จิ้มเปียโน E G C (E ต่ำสุด) → ชื่อ C/E และท่ากีตาร์ทุกท่าเบสเป็น E', () => {
  const keys = [52, 55, 60] // E3 G3 C4
  const pcs = [...new Set(keys.map(mod12))]
  const bass = mod12(Math.min(...keys))
  assert.equal(nameChord(pcs, bass)[0].name, 'C/E')
  const voicings = findVoicings(pcs, bass)
  assert.ok(voicings.length > 0)
  for (const voicing of voicings) {
    const midis = voicingToMidi(voicing)
    assert.equal(mod12(Math.min(...midis)), 4)
    assert.deepEqual([...new Set(midis.map(mod12))].sort(), [...pcs].sort())
  }
})

test('หนีบ capo: ท่าที่หาให้ + capo = โน้ตที่จิ้มเป๊ะ', () => {
  const pcs = [9, 0, 4] // Am
  const capo = 3
  const voicings = findVoicings(pcs.map((pc) => pc - capo), 9 - capo)
  assert.ok(voicings.length > 0)
  for (const voicing of voicings) {
    const midis = voicingToMidi(voicing, capo)
    assert.equal(mod12(Math.min(...midis)), 9)
    assert.deepEqual([...new Set(midis.map(mod12))].sort((a, b) => a - b), [0, 4, 9])
  }
})
