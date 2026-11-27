import { useState } from 'react'
import { formatKey, NOTE_NAMES, parseKey } from '../lib/music/notes'
import Sheet from './Sheet'

// เลือกคีย์ของเพลง (12 ตัวโน้ต × major/minor) + ทางลัด: คีย์จากคลิปไอเดียที่ผูกไว้
export default function KeyPickerSheet({ value, suggestions = [], onPick, onClose }) {
  const current = parseKey(value)
  const [mode, setMode] = useState(current?.mode ?? 'major')

  return (
    <Sheet title="Key ของเพลง" onClose={onClose}>
      {suggestions.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className="text-sm text-neutral-500">จากคลิปที่ผูกไว้</span>
          {suggestions.map((key) => (
            <button key={key} onClick={() => onPick(key)} className="rounded-full bg-neutral-800 px-3 py-1.5 text-sm">
              {key}
            </button>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        {['major', 'minor'].map((option) => (
          <button
            key={option}
            onClick={() => setMode(option)}
            className={`flex-1 rounded-lg py-2 text-sm ${mode === option ? 'bg-neutral-100 text-neutral-900' : 'bg-neutral-800'}`}
          >
            {option}
          </button>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-6 gap-2">
        {NOTE_NAMES.map((name, tonic) => {
          const selected = current && current.tonic === tonic && current.mode === mode
          return (
            <button
              key={name}
              onClick={() => onPick(formatKey({ tonic, mode }))}
              className={`rounded-lg py-3 text-sm font-medium ${selected ? 'bg-red-600' : 'bg-neutral-800 active:bg-neutral-700'}`}
            >
              {name}
            </button>
          )
        })}
      </div>
      {value && (
        <button onClick={() => onPick(null)} className="mt-3 text-sm text-neutral-400 underline underline-offset-4">
          ยังไม่ระบุคีย์
        </button>
      )}
    </Sheet>
  )
}
