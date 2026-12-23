import { mod12, noteName } from '../lib/music/notes'

// คีย์เปียโนโชว์โน้ตของคอร์ด (SPEC ข้อ 8 "ฟีเจอร์ทีหลัง": ดูคอร์ดบนคีย์เปียโน)
// รับโน้ต MIDI (จากท่าจับ + capo) แล้วไฮไลต์ตามตำแหน่งจริง โน้ตต่ำสุด (เบส) สีเข้มกว่า
// โชว์ตั้งแต่ C ของอ็อกเทฟโน้ตต่ำสุด ยาวพอครอบโน้ตสูงสุด (อย่างน้อย 2 อ็อกเทฟ)
// ส่ง from (MIDI ของ C ตัวแรก) + onTapKey มา = เป็นคีย์บอร์ดให้จิ้มเลือกโน้ตเอง (แท็บเปียโน)

const WHITE = [0, 2, 4, 5, 7, 9, 11]
const BLACK_AFTER = { 1: 0, 3: 1, 6: 3, 8: 4, 10: 5 } // ดำตัวนี้อยู่ขวาของขาวลำดับที่เท่าไหร่ในอ็อกเทฟ
const WHITE_W = 12
const WHITE_H = 52
const BLACK_W = 7.5
const BLACK_H = 32

export default function PianoKeys({ notes, className = '', from = null, octaves: minOctaves = 2, onTapKey = null }) {
  if (notes.length === 0 && from == null) return null
  const lowest = notes.length ? Math.min(...notes) : from
  const highest = notes.length ? Math.max(...notes) : from
  const start = from ?? lowest - mod12(lowest) // C ของอ็อกเทฟโน้ตต่ำสุด
  const octaves = Math.max(minOctaves, Math.ceil((highest - start + 1) / 12))
  const sounding = new Set(notes)
  const whiteCount = octaves * 7

  const keys = []
  for (let octave = 0; octave < octaves; octave++) {
    WHITE.forEach((pc, i) => keys.push({ midi: start + octave * 12 + pc, black: false, x: (octave * 7 + i) * WHITE_W }))
    for (const [pc, after] of Object.entries(BLACK_AFTER)) {
      keys.push({
        midi: start + octave * 12 + Number(pc),
        black: true,
        x: (octave * 7 + after + 1) * WHITE_W - BLACK_W / 2,
      })
    }
  }

  const fill = (key) => {
    if (!sounding.has(key.midi)) return key.black ? '#3a2a20' : '#fffaf0'
    return key.midi === lowest ? '#8a9455' : '#babf94'
  }

  // จิ้มคีย์ได้ (ใช้ pointerdown ให้ตอบไวบนจอสัมผัส ไม่ต้องรอ click)
  const tapProps = (key) =>
    onTapKey
      ? {
          onPointerDown: (event) => {
            event.preventDefault()
            onTapKey(key.midi)
          },
          className: 'cursor-pointer',
          role: 'button',
          'aria-label': `${noteName(key.midi)}${sounding.has(key.midi) ? ' (กดอยู่)' : ''}`,
        }
      : {}

  return (
    <svg
      viewBox={`0 0 ${whiteCount * WHITE_W} ${WHITE_H + 14}`}
      className={className}
      role={onTapKey ? 'group' : 'img'}
      aria-label={`โน้ต ${notes.map(noteName).join(' ')}`}
    >
      {/* ขาวก่อน แล้ววาดดำทับ */}
      {keys
        .filter((key) => !key.black)
        .map((key) => (
          <rect
            key={key.midi}
            x={key.x}
            y={0}
            width={WHITE_W - 1}
            height={WHITE_H}
            rx={1.5}
            fill={fill(key)}
            stroke="#a98b76"
            strokeWidth={0.4}
            {...tapProps(key)}
          />
        ))}
      {keys
        .filter((key) => key.black)
        .map((key) => (
          <rect
            key={key.midi}
            x={key.x}
            y={0}
            width={BLACK_W}
            height={BLACK_H}
            rx={1}
            fill={fill(key)}
            {...tapProps(key)}
          />
        ))}
      {/* ชื่อโน้ตใต้คีย์ที่กด */}
      {keys
        .filter((key) => sounding.has(key.midi))
        .map((key) => (
          <text
            key={`label${key.midi}`}
            x={key.x + (key.black ? BLACK_W : WHITE_W - 1) / 2}
            y={WHITE_H + 11}
            textAnchor="middle"
            className="pointer-events-none fill-neutral-300 text-[8px]"
          >
            {noteName(key.midi)}
          </text>
        ))}
    </svg>
  )
}
