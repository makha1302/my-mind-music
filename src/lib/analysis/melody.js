import { voicedMask } from './features.js'

// แกะโน้ตทำนองจากเสียงฮัม: แปลง "ระดับเสียงทุก 10ms" เป็น "โน้ตทีละตัว" (MIDI, เริ่มวินาทีที่, ยาวกี่วินาที)
// 1. ปัดระดับเสียงแต่ละเฟรมเป็นโน้ตที่ใกล้ที่สุด (ชดเชยร้องเพี้ยนทั้งเพลงด้วย tuning จากตัวหาคีย์)
// 2. กรองค่ามัธยฐาน 7 เฟรม (70ms) ตัดเสียงสั่น/ไถระหว่างโน้ตที่ทำให้โน้ตกะพริบไปมา
// 3. เฟรมที่เป็นโน้ตเดียวกันติดกัน = โน้ต 1 ตัว (เงียบสั้นๆ ไม่เกิน 20ms ยังนับเป็นตัวเดิม)
//    ยกเว้นตรงที่เสียง "เบาลงแล้วดังขึ้นใหม่" (หุบปาก/ขึ้นพยางค์ใหม่) = ร้องโน้ตเดิมซ้ำ แยกเป็นอีกตัว
// 4. ทิ้งโน้ตที่สั้นกว่า 80ms (ส่วนใหญ่คือช่วงไถเสียง ไม่ใช่โน้ตที่ตั้งใจร้อง)
// ได้ทำนองโดยประมาณ ไว้ช่วยหาโน้ตบนกีตาร์ ไม่ใช่โน้ตเพลงที่แม่นเป๊ะ

const MEDIAN_FRAMES = 7
const MAX_GAP_FRAMES = 2
const MIN_NOTE_SECONDS = 0.08
// ร่องเสียง: เบากว่ายอดทั้งสองข้าง (ภายใน ±VALLEY_RADIUS เฟรม) ไม่ถึง VALLEY_DEPTH เท่า
const VALLEY_RADIUS = 8
const VALLEY_DEPTH = 0.6

// หาร่องเสียงระหว่างพยางค์ (จุดต่ำสุดเฉพาะที่ ที่ลึกพอเทียบกับยอดซ้ายและขวา)
function findValleys(level) {
  const valleys = new Uint8Array(level.length)
  for (let f = 1; f < level.length - 1; f++) {
    if (level[f] > level[f - 1] || level[f] > level[f + 1]) continue
    let left = 0
    let right = 0
    for (let d = 1; d <= VALLEY_RADIUS; d++) {
      if (f - d >= 0) left = Math.max(left, level[f - d])
      if (f + d < level.length) right = Math.max(right, level[f + d])
    }
    if (level[f] < left * VALLEY_DEPTH && level[f] < right * VALLEY_DEPTH) valleys[f] = 1
  }
  return valleys
}

function medianFilter(values, width) {
  const half = Math.floor(width / 2)
  return values.map((value, i) => {
    if (value == null) return null
    const window = []
    for (let j = Math.max(0, i - half); j <= Math.min(values.length - 1, i + half); j++) {
      if (values[j] != null) window.push(values[j])
    }
    window.sort((a, b) => a - b)
    return window[Math.floor(window.length / 2)]
  })
}

export function extractMelody(features, { tuningCents = 0 } = {}) {
  const { midi, fps } = features
  const mask = voicedMask(features, { minClarity: 0.8 })
  const tuning = tuningCents / 100
  const raw = Array.from(midi, (value, f) => (mask[f] ? Math.round(value - tuning) : null))
  const notes = medianFilter(raw, MEDIAN_FRAMES)
  const valleys = findValleys(features.level)

  const result = []
  let current = null // { midi, startFrame, endFrame }
  let gap = 0
  const close = () => {
    if (!current) return
    const duration = (current.endFrame - current.startFrame + 1) / fps
    if (duration >= MIN_NOTE_SECONDS) {
      result.push({ midi: current.midi, start: current.startFrame / fps, duration })
    }
    current = null
  }

  notes.forEach((note, f) => {
    // ร่องเสียง = จบโน้ตตรงนี้ เฟรมถัดไปที่มีเสียงคือโน้ตใหม่ (แม้เป็นโน้ตเดิม)
    if (valleys[f]) {
      close()
      gap = 0
      return
    }
    if (note == null) {
      gap++
      if (gap > MAX_GAP_FRAMES) close()
      return
    }
    if (current && note === current.midi) {
      current.endFrame = f
    } else {
      close()
      current = { midi: note, startFrame: f, endFrame: f }
    }
    gap = 0
  })
  close()
  return result
}
