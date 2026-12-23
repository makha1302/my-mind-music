// Tap tempo: แตะตามจังหวะ แล้วคำนวณ BPM จากระยะห่างระหว่างแตะ
// ใช้ค่ามัธยฐานของช่วงห่าง (ไม่ใช่ค่าเฉลี่ย) แตะพลาดไป 1 ครั้งผลจะไม่เพี้ยนตาม
// เว้นเกิน 2 วินาที = เริ่มนับใหม่

// ช่วง BPM ที่ตั้งได้ (เมโทรนอม และ BPM ของเพลง)
export const MIN_BPM = 40
export const MAX_BPM = 240

const RESET_MS = 2000
const KEEP_TAPS = 12

export function createTapTempo() {
  let taps = []
  return {
    // คืน { bpm (null ถ้ายังแตะไม่พอ), count }
    tap(now = performance.now()) {
      if (taps.length && now - taps[taps.length - 1] > RESET_MS) taps = []
      taps.push(now)
      if (taps.length > KEEP_TAPS) taps.shift()
      if (taps.length < 4) return { bpm: null, count: taps.length }
      const gaps = taps.slice(1).map((t, i) => t - taps[i]).sort((a, b) => a - b)
      const median = gaps[Math.floor(gaps.length / 2)]
      return { bpm: Math.round(60000 / median), count: taps.length }
    },
    reset() {
      taps = []
    },
  }
}
