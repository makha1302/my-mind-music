import { useEffect, useState } from 'react'
import { getChordInstrument, onChordInstrumentChange, setChordInstrument } from '../lib/music/chordSound'
import Icon from './Icon'

const OPTIONS = [
  ['guitar', 'เสียงกีตาร์'],
  ['piano', 'เสียงเปียโน'],
]

// สลับว่าปุ่มฟังคอร์ดเป็นเสียงกีตาร์หรือเปียโน (จำไว้ในเครื่อง ใช้ทุกหน้า)
export default function InstrumentToggle({ className = '' }) {
  const [instrument, setInstrument] = useState(getChordInstrument)
  useEffect(() => onChordInstrumentChange(setInstrument), [])

  return (
    <div className={`seg shrink-0 ${className}`} role="group" aria-label="เสียงตอนฟังคอร์ด">
      {OPTIONS.map(([value, label]) => (
        <button key={value} onClick={() => setChordInstrument(value)} aria-pressed={instrument === value} aria-label={label} title={label}>
          <Icon name={value} />
        </button>
      ))}
    </div>
  )
}
