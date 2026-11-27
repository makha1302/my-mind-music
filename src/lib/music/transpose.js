import { transposeChordName } from './chordNames.js'
import { chordDisplayName, chordNamesForVoicing } from './chords.js'
import { voicingsForChordName } from './chordShapes.js'
import { MAX_FRET } from './guitar.js'
import { formatKey, mod12, parseKey } from './notes.js'

// เปลี่ยนคีย์เพลง (เลื่อนขึ้น/ลงทีละครึ่งเสียง) — ใช้ตอนร้องแล้วสูง/ต่ำไป

// คีย์ใหม่ เช่น "A minor" +2 → "B minor" (ไม่มีคีย์ = null)
export function transposeKey(keyText, semitones) {
  const key = parseKey(keyText)
  return key ? formatKey({ tonic: mod12(key.tonic + semitones), mode: key.mode }) : null
}

// เลื่อนทุกสายเท่ากัน (เหมือนเลื่อนทั้งมือขึ้นลงคอกีตาร์) เลือกทางที่ช่องไม่เกินคอ และอยู่ต่ำที่สุด
function shiftVoicing(voicing, semitones) {
  const candidates = [mod12(semitones), mod12(semitones) - 12]
    .map((shift) => voicing.map((fret) => (fret < 0 ? -1 : fret + shift)))
    .filter((shifted) => shifted.every((fret) => fret === -1 || (fret >= 0 && fret <= MAX_FRET)))
  if (candidates.length === 0) return null
  const highest = (v) => Math.max(...v)
  return candidates.sort((a, b) => highest(a) - highest(b))[0]
}

// คอร์ดใหม่หลังเปลี่ยนคีย์: { voicing, chosenName }
// 1. ถ้ามีท่าสำเร็จรูปของชื่อใหม่ (ท่าเปิดก่อน แล้วท่าทาบที่ช่องต่ำสุด) ใช้ท่านั้น จับง่ายกว่า
// 2. ไม่งั้น (คอร์ดแปลกๆ ที่สร้างเอง) เลื่อนท่าเดิมทั้งท่า ชื่อยังถูกเสมอ เพราะทุกโน้ตเลื่อนเท่ากัน
export function transposeChord(chord, semitones) {
  const name = chordDisplayName(chord).shape
  const target = transposeChordName(name, semitones)
  if (!semitones || mod12(semitones) === 0) return { voicing: chord.voicing, chosenName: chord.chosenName ?? null }
  const ready = voicingsForChordName(target)
  if (ready.length > 0) return { voicing: ready[0].voicing, chosenName: target }
  const shifted = shiftVoicing(chord.voicing, semitones)
  if (!shifted) return null
  // ชื่อที่เลือกไว้ (เช่น Am/D) เลื่อนตามไปด้วย ถ้าตัวหาชื่อยังเรียกชื่อนี้ได้
  const names = chordNamesForVoicing(shifted).map((n) => n.name)
  return { voicing: shifted, chosenName: names.includes(target) ? target : (names[0] ?? target) }
}

// เปลี่ยนด้วย capo แทน (ท่าเดิมทั้งหมด): capo ใหม่ = เดิม + ครึ่งเสียง ต้องอยู่ในช่วง 0–12
// คืน null ถ้าทำไม่ได้ (เช่นลดคีย์ทั้งที่ไม่มี capo)
export function capoForTranspose(currentCapo, semitones) {
  const next = (currentCapo ?? 0) + semitones
  return next >= 0 && next <= 12 ? next : null
}
