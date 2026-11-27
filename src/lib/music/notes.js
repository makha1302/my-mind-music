// พื้นฐานดนตรีที่ใช้ร่วมกันทั้งแอป (หาคีย์ ขั้นที่ 2 และระบบคอร์ด ขั้นที่ 3)
// pitch class = ตัวโน้ตโดยไม่สนอ็อกเทฟ เป็นเลข 0–11 (0 = C, 1 = C#, ..., 9 = A, 11 = B)
// MIDI = เลขโน้ตแบบมีอ็อกเทฟ (60 = C กลางเปียโน, 69 = A440)

// ชื่อโน้ตแบบที่มือกีตาร์ใช้กันบ่อย: ชาร์ปสำหรับ C# F#, แฟลตสำหรับ Eb Ab Bb
export const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']

// ชื่ออื่นที่ผู้ใช้อาจพิมพ์มา (ใช้ตอนอ่านคีย์ที่เก็บไว้ / เทียบกับ vocalremover)
const ALIASES = {
  'B#': 0, Db: 1, 'D#': 3, Fb: 4, 'E#': 5, Gb: 6, 'G#': 8, 'A#': 10, Cb: 11,
}

export const mod12 = (n) => ((n % 12) + 12) % 12

export function noteName(pitchClass) {
  return NOTE_NAMES[mod12(pitchClass)]
}

// "C#" / "Db" / "c#" → 1, ไม่รู้จัก → null
export function parseNoteName(text) {
  const clean = text.trim()
  const name = clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase()
  const index = NOTE_NAMES.indexOf(name)
  if (index >= 0) return index
  return ALIASES[name] ?? null
}

export const midiToPitchClass = (midi) => mod12(Math.round(midi))

// ความถี่ (Hz) ↔ MIDI แบบทศนิยม (69.5 = เพี้ยนจาก A ไปครึ่งเสียง)
export const frequencyToMidi = (hz) => 69 + 12 * Math.log2(hz / 440)
export const midiToFrequency = (midi) => 440 * 2 ** ((midi - 69) / 12)

// ---------------------------------------------------------------------------
// คีย์ เก็บเป็นข้อความ "A minor" / "C# major" (รูปแบบเดียวกับ vocalremover.org)
// ---------------------------------------------------------------------------

export const MODES = ['major', 'minor']

export function formatKey({ tonic, mode }) {
  return `${noteName(tonic)} ${mode}`
}

// "A minor" / "am" / "A min" / "C#" (ไม่บอก = major) → { tonic, mode } หรือ null
export function parseKey(text) {
  if (!text) return null
  const match = text.trim().match(/^([A-Ga-g][#b]?)\s*(major|minor|maj|min|m)?$/i)
  if (!match) return null
  const tonic = parseNoteName(match[1])
  if (tonic == null) return null
  const modeText = (match[2] ?? '').toLowerCase()
  const mode = modeText === 'm' || modeText.startsWith('min') ? 'minor' : 'major'
  return { tonic, mode }
}

// คีย์ทั้ง 24 ตัว เรียง C major, C minor, C# major, ... ไว้ทำปุ่มเลือก
export const ALL_KEYS = NOTE_NAMES.flatMap((_, tonic) => MODES.map((mode) => ({ tonic, mode })))

// คีย์คู่ขนาน (relative) ใช้โน้ตชุดเดียวกัน: A minor ↔ C major
export function relativeKey({ tonic, mode }) {
  return mode === 'minor' ? { tonic: mod12(tonic + 3), mode: 'major' } : { tonic: mod12(tonic - 3), mode: 'minor' }
}

export function sameKey(a, b) {
  return a != null && b != null && a.tonic === b.tonic && a.mode === b.mode
}
