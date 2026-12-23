import { useState } from 'react'
import { keyColor } from '../lib/music/keyColor'
import { formatKey, NOTE_NAMES, parseKey } from '../lib/music/notes'
import Segmented from './Segmented'

const MODES = [
  ['major', 'major'],
  ['minor', 'minor'],
]

// ปุ่มเลือกคีย์ 12 ตัวโน้ต × major/minor ใช้ทั้งคีย์ของเพลงและคีย์ของคลิป
// ปุ่มสีตามคีย์: คีย์ที่สีใกล้กัน = โน้ตใกล้กัน (ดู keyColor.js)
export default function KeyGrid({ value, onPick, defaultMode = 'major' }) {
  const current = parseKey(value)
  const [mode, setMode] = useState(current?.mode ?? defaultMode)
  return (
    <>
      <Segmented label="major หรือ minor" options={MODES} value={mode} onChange={setMode} />
      <div className="mt-2 grid grid-cols-6 gap-2">
        {NOTE_NAMES.map((name, tonic) => {
          const key = formatKey({ tonic, mode })
          const selected = current && current.tonic === tonic && current.mode === mode
          return (
            <button
              key={name}
              onClick={() => onPick(key)}
              aria-pressed={Boolean(selected)}
              aria-label={key}
              style={selected ? { backgroundColor: keyColor(key, { fill: true }) } : { color: keyColor(key) }}
              className={`min-h-11 rounded-[10px] text-sm font-semibold transition-colors ${selected ? 'text-on-key' : 'bg-neutral-800 active:bg-neutral-700'}`}
            >
              {name}
              {mode === 'minor' && 'm'}
            </button>
          )
        })}
      </div>
    </>
  )
}
