import { keyColor, shortKey } from '../lib/music/keyColor'

// ป้าย Key สีตามวง circle of fifths: "A minor" → Am สีเหลืองชอล์ก
// unsure = ตัววิเคราะห์ไม่ค่อยแน่ใจ ("?" ต่อท้าย)
export default function KeyChip({ value, unsure = false, className = '' }) {
  if (!value) return null
  return (
    <span className={`key-chip ${className}`} style={{ '--key': keyColor(value) }} title={value} aria-label={`คีย์ ${value}`}>
      {shortKey(value) || value}
      {unsure && '?'}
    </span>
  )
}
