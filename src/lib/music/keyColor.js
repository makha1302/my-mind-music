import { mod12, noteName, parseKey, relativeKey } from './notes.js'

// สีประจำ Key: เรียงตาม circle of fifths ทีละ 30° รอบวงสี
// คีย์ที่อยู่ติดกันในวง (โน้ตต่างกันตัวเดียว เช่น C กับ G) สีเลยใกล้กัน มองรายการแล้วรู้ว่าไอเดียไหนน่าจะเข้ากันได้
// คีย์คู่ขนาน (A minor ↔ C major ใช้โน้ตชุดเดียวกัน) สีเดียวกัน minor หม่นกว่านิดหนึ่ง
const START_HUE = 95 // C major = เหลืองชอล์ก

export function keyHue(key) {
  const parsed = typeof key === 'string' ? parseKey(key) : key
  if (!parsed) return null
  const { tonic } = parsed.mode === 'minor' ? relativeKey(parsed) : parsed
  return (mod12(tonic * 7) * 30 + START_HUE) % 360
}

// คืนสีเป็นข้อความ CSS หรือ undefined ถ้ายังไม่รู้คีย์ (ใส่ใน style ได้เลย)
export function keyColor(key) {
  const parsed = parseKey(key)
  if (!parsed) return undefined
  return parsed.mode === 'minor' ? `oklch(0.79 0.105 ${keyHue(parsed)})` : `oklch(0.86 0.12 ${keyHue(parsed)})`
}

// "A minor" → "Am", "C# major" → "C#" (แบบที่เขียนบนชาร์ตเพลง สั้นพอใส่ในรายการ)
export function shortKey(key) {
  const parsed = parseKey(key)
  return parsed ? noteName(parsed.tonic) + (parsed.mode === 'minor' ? 'm' : '') : ''
}
