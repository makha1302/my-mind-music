import { useState } from 'react'
import { createTapTempo, MAX_BPM, MIN_BPM } from '../lib/tapTempo'
import Icon from './Icon'

const clamp = (value) => Math.max(MIN_BPM, Math.min(MAX_BPM, Math.round(value)))

// ตั้ง BPM ของเพลง: พิมพ์เลข หรือแตะตามจังหวะ (value = null คือยังไม่ตั้ง)
export default function TempoPicker({ value, onChange }) {
  const [draft, setDraft] = useState(null) // ข้อความในช่องระหว่างพิมพ์ (null = ไม่ได้พิมพ์อยู่)
  const [tapper] = useState(createTapTempo)

  function commit() {
    if (draft == null) return
    const text = draft.trim()
    const number = Number(text)
    if (!text) onChange(null)
    else if (Number.isFinite(number) && number > 0) onChange(clamp(number))
    setDraft(null)
  }

  return (
    <div className="flex w-full items-center gap-2">
      <label htmlFor="song-bpm" className="label mr-1">
        BPM
      </label>
      <input
        id="song-bpm"
        inputMode="numeric"
        enterKeyHint="done"
        autoComplete="off"
        value={draft ?? value ?? ''}
        placeholder="ไม่ตั้ง"
        onChange={(event) => {
          const text = event.target.value.replace(/[^\d.]/g, '')
          setDraft(text)
          // เลขใช้ได้แล้วเซฟเลย ไม่รอออกจากช่อง (Safari บางทีปิดแผ่นไปโดยไม่ส่ง blur) / เลขแปลกๆ ค่อยปัดตอน blur
          const number = Number(text)
          if (number >= MIN_BPM && number <= MAX_BPM) onChange(Math.round(number))
        }}
        onBlur={commit}
        onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
        className="field w-24 text-center font-semibold tabular-nums placeholder:font-normal"
      />
      <button
        onPointerDown={() => {
          const { bpm } = tapper.tap()
          if (!bpm) return
          setDraft(null)
          onChange(clamp(bpm))
        }}
        className="btn flex-1 select-none"
      >
        แตะตามจังหวะ
      </button>
      {value != null && (
        <button onClick={() => onChange(null)} aria-label="ล้าง BPM" title="ล้าง BPM" className="icon-btn text-neutral-400">
          <Icon name="close" />
        </button>
      )}
    </div>
  )
}
