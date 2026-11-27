import { nameChord, transposeChordName } from './chordNames.js'
import { voicingToMidi } from './guitar.js'
import { mod12 } from './notes.js'

// รวมทุกอย่างของ "คอร์ด 1 ตัว" ไว้ที่เดียว: จากท่าจับ → โน้ต → ชื่อที่เป็นไปได้ → ชื่อเสียงจริงเมื่อมี capo
// เก็บคอร์ดเป็นโน้ตแยกจากท่าจับ (SPEC 7) วันหน้าเพิ่มเปียโนได้โดยไม่ต้องรื้อ

// ชื่อที่เป็นไปได้ทั้งหมดของท่าจับ (คิดตามรูปท่า ไม่สน capo)
export function chordNamesForVoicing(voicing) {
  const midi = voicingToMidi(voicing)
  if (midi.length === 0) return []
  const bass = mod12(Math.min(...midi))
  return nameChord(midi.map(mod12), bass)
}

// ชื่อที่จะโชว์ของคอร์ดในโปรเจกต์
// - shape = ชื่อท่าจับ (ที่ผู้ใช้เลือก หรืออันดับ 1 ถ้ายังไม่เลือก)
// - sounding = เสียงจริงเมื่อหนีบ capo (null ถ้าไม่มี capo)
export function chordDisplayName({ voicing, chosenName }, capo = 0) {
  const shape = chosenName || chordNamesForVoicing(voicing)[0]?.name || '?'
  return { shape, sounding: capo ? transposeChordName(shape, capo) : null }
}

// คอร์ดมาตรฐานให้เลือก (SPEC 4.3 ทางที่ 1) ท่าที่มือกีตาร์ใช้กันบ่อย
// เทสใน tests/chords.test.js ว่าตัวหาชื่อเรียกทุกท่าในนี้ได้ชื่อเดียวกับที่เขียนไว้
export const STANDARD_CHORDS = [
  { name: 'C', voicing: [-1, 3, 2, 0, 1, 0] },
  { name: 'Cmaj7', voicing: [-1, 3, 2, 0, 0, 0] },
  { name: 'C7', voicing: [-1, 3, 2, 3, 1, 0] },
  { name: 'Cadd9', voicing: [-1, 3, 2, 0, 3, 0] },
  { name: 'Cm', voicing: [-1, 3, 5, 5, 4, 3] },
  { name: 'C#m', voicing: [-1, 4, 6, 6, 5, 4] },
  { name: 'D', voicing: [-1, -1, 0, 2, 3, 2] },
  { name: 'Dm', voicing: [-1, -1, 0, 2, 3, 1] },
  { name: 'D7', voicing: [-1, -1, 0, 2, 1, 2] },
  { name: 'Dm7', voicing: [-1, -1, 0, 2, 1, 1] },
  { name: 'Dmaj7', voicing: [-1, -1, 0, 2, 2, 2] },
  { name: 'Dsus2', voicing: [-1, -1, 0, 2, 3, 0] },
  { name: 'Dsus4', voicing: [-1, -1, 0, 2, 3, 3] },
  { name: 'Eb', voicing: [-1, 6, 5, 3, 4, 3] },
  { name: 'E', voicing: [0, 2, 2, 1, 0, 0] },
  { name: 'Em', voicing: [0, 2, 2, 0, 0, 0] },
  { name: 'E7', voicing: [0, 2, 0, 1, 0, 0] },
  { name: 'Em7', voicing: [0, 2, 0, 0, 0, 0] },
  { name: 'Esus4', voicing: [0, 2, 2, 2, 0, 0] },
  { name: 'F', voicing: [1, 3, 3, 2, 1, 1] },
  { name: 'Fm', voicing: [1, 3, 3, 1, 1, 1] },
  { name: 'Fmaj7', voicing: [-1, -1, 3, 2, 1, 0] },
  { name: 'F#', voicing: [2, 4, 4, 3, 2, 2] },
  { name: 'F#m', voicing: [2, 4, 4, 2, 2, 2] },
  { name: 'G', voicing: [3, 2, 0, 0, 0, 3] },
  { name: 'G7', voicing: [3, 2, 0, 0, 0, 1] },
  { name: 'Gmaj7', voicing: [3, 2, 0, 0, 0, 2] },
  { name: 'Gsus4', voicing: [3, 3, 0, 0, 1, 3] },
  { name: 'G#m', voicing: [4, 6, 6, 4, 4, 4] },
  { name: 'Ab', voicing: [4, 6, 6, 5, 4, 4] },
  { name: 'A', voicing: [-1, 0, 2, 2, 2, 0] },
  { name: 'Am', voicing: [-1, 0, 2, 2, 1, 0] },
  { name: 'A7', voicing: [-1, 0, 2, 0, 2, 0] },
  { name: 'Am7', voicing: [-1, 0, 2, 0, 1, 0] },
  { name: 'Amaj7', voicing: [-1, 0, 2, 1, 2, 0] },
  { name: 'Asus2', voicing: [-1, 0, 2, 2, 0, 0] },
  { name: 'Asus4', voicing: [-1, 0, 2, 2, 3, 0] },
  { name: 'Bb', voicing: [-1, 1, 3, 3, 3, 1] },
  { name: 'B', voicing: [-1, 2, 4, 4, 4, 2] },
  { name: 'Bm', voicing: [-1, 2, 4, 4, 3, 2] },
  { name: 'B7', voicing: [-1, 2, 1, 2, 0, 2] },
  { name: 'Bm7', voicing: [-1, 2, 0, 2, 0, 2] },
]
