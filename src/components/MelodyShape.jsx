import { noteName } from '../lib/music/notes'

const HEIGHT = 64
const PAD = 14 // ที่ว่างบน/ล่าง ให้ชื่อโน้ตสูงสุดกับต่ำสุด

// รูปทำนองที่ฮัม: ขีดละโน้ต สูง = เสียงสูง ยาว = ลากนาน (เหมือนม้วนเปียโน) เห็นว่าทำนองขึ้นลงยังไงโดยไม่ต้องอ่านโน้ต
// ตำแหน่งแนวนอนตามเวลาจริง / active = ลำดับโน้ตที่กำลังเล่น
export default function MelodyShape({ melody, color, active = -1 }) {
  const start = melody[0].start
  const last = melody[melody.length - 1]
  const total = Math.max(0.1, last.start + last.duration - start)
  const pitches = melody.map((note) => note.midi)
  const low = Math.min(...pitches)
  const high = Math.max(...pitches)
  const y = (midi) => PAD + (1 - (midi - low) / Math.max(1, high - low)) * (HEIGHT - PAD * 2)

  return (
    <div className="relative overflow-hidden rounded-xl bg-neutral-950 px-3" role="img" aria-label={`ทำนอง: ${pitches.map(noteName).join(' ')}`}>
      <div className="relative" style={{ height: HEIGHT, color: color ?? 'var(--color-neutral-300)' }}>
        {melody.map((note, i) => (
          <span
            key={i}
            className="absolute h-1.5 -translate-y-1/2 rounded-full bg-current transition-opacity"
            style={{
              left: `${((note.start - start) / total) * 100}%`,
              width: `max(4px, calc(${(note.duration / total) * 100}% - 2px))`,
              top: y(note.midi),
              opacity: active === -1 || active === i ? 1 : 0.35,
            }}
          />
        ))}
      </div>
    </div>
  )
}
