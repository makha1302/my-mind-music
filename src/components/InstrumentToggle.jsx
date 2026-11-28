import { useEffect, useState } from 'react'
import { getChordInstrument, onChordInstrumentChange, setChordInstrument } from '../lib/music/chordSound'

// สลับว่าปุ่ม ▶ ฟังคอร์ด เป็นเสียงกีตาร์หรือเปียโน (จำไว้ในเครื่อง ใช้ทุกหน้า)
export default function InstrumentToggle({ className = '' }) {
  const [instrument, setInstrument] = useState(getChordInstrument)
  useEffect(() => onChordInstrumentChange(setInstrument), [])

  return (
    <div
      className={`flex rounded-full bg-neutral-800 p-0.5 text-sm ${className}`}
      role="group"
      aria-label="เสียงตอนฟังคอร์ด"
    >
      {[
        ['guitar', '🎸', 'เสียงกีตาร์'],
        ['piano', '🎹', 'เสียงเปียโน'],
      ].map(([value, icon, label]) => (
        <button
          key={value}
          onClick={() => setChordInstrument(value)}
          aria-pressed={instrument === value}
          aria-label={label}
          title={label}
          className={`rounded-full px-2.5 py-1.5 ${instrument === value ? 'bg-neutral-100' : 'opacity-60'}`}
        >
          {icon}
        </button>
      ))}
    </div>
  )
}
