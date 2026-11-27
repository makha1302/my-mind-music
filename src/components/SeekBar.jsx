import { formatDuration } from '../lib/format'

// แถบตำแหน่งตอนเล่นคลิป ลากเพื่อกระโดดไปท่อนที่ต้องการ
// duration ใช้ค่าที่จดไว้ตอนอัด (ไฟล์ webm จากบางเครื่องไม่บอกความยาวในตัวไฟล์)
export default function SeekBar({ position, duration, onSeek }) {
  const max = Math.max(duration || 0, position, 0.1)
  return (
    <div className="flex items-center gap-2 text-xs tabular-nums text-neutral-400">
      <span className="w-9 text-right">{formatDuration(position)}</span>
      <input
        type="range"
        min={0}
        max={max}
        step={0.1}
        value={Math.min(position, max)}
        onChange={(event) => onSeek(Number(event.target.value))}
        aria-label="ตำแหน่งที่เล่น"
        className="h-6 min-w-0 flex-1 accent-red-500"
      />
      <span className="w-9">{formatDuration(max)}</span>
    </div>
  )
}
