import { parseKey, relativeKey, sameKey } from '../music/notes.js'

// เกณฑ์ตัดสินผลเทียบกับค่าจริง (vocalremover.org) ใช้ในห้องทดลอง
// BPM: ห่างไม่เกิน 3 = ตรง, เป็นครึ่ง/สองเท่า = "½×2" (กดปุ่มเดียวแก้ได้), อื่นๆ = ผิด
export function gradeTempo(found, truth) {
  if (found == null || !truth) return null
  if (Math.abs(found - truth) <= 3) return 'exact'
  if (Math.abs(found * 2 - truth) <= 3 || Math.abs(found / 2 - truth) <= 3) return 'octave'
  return 'wrong'
}

// Key: ตรงทั้งตัวโน้ตและ major/minor = ตรง, คีย์คู่ขนาน (A minor ↔ C major) = "ใกล้", อื่นๆ = ผิด
export function gradeKey(foundText, truthText) {
  const found = parseKey(foundText)
  const truth = parseKey(truthText)
  if (!found || !truth) return null
  if (sameKey(found, truth)) return 'exact'
  if (sameKey(found, relativeKey(truth))) return 'relative'
  return 'wrong'
}

export const GRADE_LABEL = {
  exact: '✓',
  octave: '½×2',
  relative: 'ใกล้',
  wrong: '✗',
}
