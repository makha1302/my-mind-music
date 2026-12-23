const pad = (n) => String(n).padStart(2, '0')

// ชื่อคลิปเริ่มต้น เช่น "2026-10-30 16:38:05"
// ใส่วินาทีด้วย เพราะอัดหลายคลิปติดๆ กันในนาทีเดียวได้
export function defaultClipName(date) {
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  )
}

// ชื่อโฟลเดอร์เริ่มต้นตอนผู้ใช้ไม่ได้พิมพ์ชื่อ เช่น "2026-10-30 16:38"
export function defaultFolderName(date) {
  return defaultClipName(date).slice(0, -3)
}

// วันที่แบบคนพูดกัน: "วันนี้", "เมื่อวาน", "3 วันก่อน", เก่ากว่าสัปดาห์ = วันที่ (ปีเดียวกันไม่ต้องบอกปี)
export function formatDay(ms, now = Date.now()) {
  const date = new Date(ms)
  const midnight = (time) => new Date(time).setHours(0, 0, 0, 0)
  const days = Math.round((midnight(now) - midnight(ms)) / 86_400_000)
  if (days <= 0) return 'วันนี้'
  if (days === 1) return 'เมื่อวาน'
  if (days < 7) return `${days} วันก่อน`
  const sameYear = date.getFullYear() === new Date(now).getFullYear()
  return date.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: '2-digit' }) })
}

// วินาที → "1:05"
export function formatDuration(seconds) {
  const total = Math.floor(seconds)
  return `${Math.floor(total / 60)}:${pad(total % 60)}`
}
