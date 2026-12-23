import { useState } from 'react'
import { hexToHsl, hslToHex, INK, inkOn, normalizeHex, PAPERS } from '../lib/ink'
import Sheet from './Sheet'

// สีสำเร็จรูป 24 สี: แถวละ 6 (หมึก+น้ำตาล / แดง-ส้ม-เหลือง / เขียว-ฟ้า / น้ำเงิน-ม่วง-ชมพู)
const SWATCHES = [
  [INK, '#6f5140', '#a98b76', '#bfa28c', '#8a8178', '#4d5a52'],
  ['#8c2f24', '#c2412d', '#e0674a', '#d9822b', '#c99a1e', '#e3bd4f'],
  ['#4f5d2f', '#7d8a55', '#9fa874', '#2f7d5b', '#2a8c8c', '#5fb0b7'],
  ['#2b4a7a', '#3f7fbf', '#6b5bb0', '#94529e', '#c04f7c', '#e08aa4'],
].flat()
const HIGHLIGHTS = ['#facc15', '#fb923c', '#f87171', '#f472b6', '#c084fc', '#60a5fa', '#2dd4bf', '#a3c94a', '#babf94', '#a98b76', '#e0a21b', '#94a3b8']

const SLIDERS = [
  { part: 'h', label: 'เฉดสี', max: 360, track: () => 'linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)' },
  { part: 's', label: 'ความสด', max: 100, track: ({ h, l }) => `linear-gradient(to right, hsl(${h} 0% ${l}%), hsl(${h} 100% ${l}%))` },
  { part: 'l', label: 'ความสว่าง', max: 100, track: ({ h, s }) => `linear-gradient(to right, #000, hsl(${h} ${s}% 50%), #fff)` },
]

// แผ่นเลือกสีปากกา/ไฮไลต์: แตะสีสำเร็จรูป = ใช้เลย, ผสมเอง = เลื่อน 3 แถบหรือใส่รหัสสี แล้วกด "ใช้สีนี้"
export default function ColorSheet({ title, value, paper, highlight = false, onPick, onClose }) {
  const shown = (color) => (highlight ? color : inkOn(color, paper))
  // เก็บเป็น HSL ระหว่างเลื่อน (แปลงกลับไปกลับมาผ่าน hex แล้วเฉดจะหายตอนลากไปสุดดำ/ขาว)
  const [hsl, setHsl] = useState(() => hexToHsl(shown(value)))
  const [text, setText] = useState(null) // กำลังพิมพ์รหัสสีอยู่ (null = โชว์ตามแถบเลื่อน)
  const hex = hslToHex(hsl)
  const real = shown(hex)

  return (
    <Sheet title={title} onClose={onClose}>
      <div className="grid grid-cols-6 gap-1" role="group" aria-label="สีสำเร็จรูป">
        {(highlight ? HIGHLIGHTS : SWATCHES).map((color) => (
          <button
            key={color}
            onClick={() => onPick(color)}
            aria-label={color === INK ? 'สีหมึกปกติ' : `สี ${color}`}
            aria-pressed={color === value}
            className="flex min-h-12 items-center justify-center rounded-[10px] active:bg-neutral-800"
          >
            <span
              className={`size-8 rounded-full ${color === value ? 'ring-2 ring-neutral-100 ring-offset-2 ring-offset-neutral-900' : ''}`}
              style={{ backgroundColor: shown(color) }}
            />
          </button>
        ))}
      </div>

      <h3 className="mt-4 mb-2 font-semibold">ผสมสีเอง</h3>
      <div className="rounded-xl ring-1 ring-neutral-700 ring-inset" style={{ backgroundColor: PAPERS[paper].background }}>
        <svg viewBox="0 0 300 64" preserveAspectRatio="xMidYMid slice" className="block h-20 w-full" role="img" aria-label="ตัวอย่างสีบนกระดาษ">
          <path d="M0 48H300" stroke={PAPERS[paper].lines} />
          <path
            d="M24 44c10-34 24-34 20-8s14 16 22-2 20-14 14 4 16 12 24-4 20-14 14 6 18 8 26-6 22-14 16 4 22 10 34-8 26-10 36-2"
            fill="none"
            stroke={real}
            strokeOpacity={highlight ? 0.45 : 1}
            strokeWidth={highlight ? 16 : 4}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      {real !== hex && <p className="label mt-2">สีนี้กลืนกับกระดาษ แอปเลยปรับให้ชัดขึ้นนิดหนึ่ง</p>}

      <div className="mt-3 flex flex-col gap-1">
        {SLIDERS.map(({ part, label, max, track }) => (
          <label key={part} className="flex min-h-11 items-center gap-3 text-sm">
            <span className="w-20 shrink-0 text-neutral-300">{label}</span>
            <input
              type="range"
              min={0}
              max={max}
              value={Math.round(hsl[part])}
              onChange={(event) => {
                setText(null)
                setHsl({ ...hsl, [part]: Number(event.target.value) })
              }}
              className="color-range min-w-0 flex-1"
              style={{ '--track': track(hsl) }}
            />
          </label>
        ))}
      </div>

      <div className="mt-3 flex gap-2">
        <input
          value={text ?? hex}
          onChange={(event) => {
            setText(event.target.value)
            const typed = normalizeHex(event.target.value)
            if (typed) setHsl(hexToHsl(typed))
          }}
          onBlur={() => setText(null)}
          aria-label="รหัสสี"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          maxLength={7}
          className="field w-32 flex-none tabular-nums"
        />
        <button onClick={() => onPick(hex)} className="btn btn-primary flex-1">
          ใช้สีนี้
        </button>
      </div>
    </Sheet>
  )
}
