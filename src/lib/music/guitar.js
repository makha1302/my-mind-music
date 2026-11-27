import { mod12 } from './notes.js'

// กีตาร์จูนมาตรฐาน E A D G B E (SPEC 4.3 ใช้แค่จูนนี้)
// ท่าจับ (voicing) = อาร์เรย์ 6 ช่อง เรียงจากสายเส้นใหญ่สุด (E ต่ำ) ไปเส้นเล็กสุด (E สูง)
//   -1 = ไม่ดีด (X), 0 = สายเปิด, 1+ = ช่องที่กด
// เช่น Dm7 ท่าที่ SPEC ยกตัวอย่าง "X-5-7-5-6-5" = [-1, 5, 7, 5, 6, 5]

export const TUNING = [40, 45, 50, 55, 59, 64] // MIDI ของสายเปิด E2 A2 D3 G3 B3 E4
export const STRING_NAMES = ['E', 'A', 'D', 'G', 'B', 'e']
export const MAX_FRET = 20

// โน้ต (MIDI) ที่ดังออกมา เรียงจากต่ำไปสูง capo = ช่องที่หนีบ (ท่าเดิม เสียงสูงขึ้น capo ครึ่งเสียง)
export function voicingToMidi(voicing, capo = 0) {
  return voicing
    .map((fret, string) => (fret < 0 ? null : TUNING[string] + fret + capo))
    .filter((midi) => midi != null)
}

export function voicingPitchClasses(voicing, capo = 0) {
  return voicingToMidi(voicing, capo).map(mod12)
}

// "X-5-7-5-6-5" ↔ [-1, 5, 7, 5, 6, 5] (ใช้โชว์ / พิมพ์ท่าเอง)
export function formatVoicing(voicing) {
  return voicing.map((fret) => (fret < 0 ? 'X' : String(fret))).join('-')
}

export function parseVoicing(text) {
  const parts = text.trim().toUpperCase().split(/[-\s,]+/)
  if (parts.length !== 6) return null
  const voicing = parts.map((part) => (part === 'X' ? -1 : Number(part)))
  return voicing.every((fret) => Number.isInteger(fret) && fret >= -1 && fret <= MAX_FRET) ? voicing : null
}

// ช่วงช่องที่ควรโชว์ในรูปท่าจับ (เริ่มช่องไหน กี่ช่อง)
// ถ้ากดไม่เกินช่อง 4 โชว์ตั้งแต่หัวกีตาร์ (nut) ไม่งั้นเริ่มที่ช่องต่ำสุดที่กด
export function diagramWindow(voicing, frets = 5) {
  const pressed = voicing.filter((fret) => fret > 0)
  const highest = Math.max(0, ...pressed)
  if (highest <= frets - 1) return { startFret: 1, frets }
  const lowest = Math.min(...pressed)
  return { startFret: lowest, frets: Math.max(frets, highest - lowest + 1) }
}
