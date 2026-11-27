import { useEffect, useState } from 'react'
import { createMetronome } from '../lib/metronome'
import { createTapTempo } from '../lib/tapTempo'

const chip = 'rounded-full bg-neutral-800 px-3 py-1.5 text-sm active:bg-neutral-700'
const MIN_BPM = 40
const MAX_BPM = 240

// เมโทรนอมในแท็บเสียงร้อง: ใส่หูฟังแล้วร้องตามจังหวะ (เปิดลำโพงเสียงคลิกจะติดไปในไฟล์ที่อัดด้วย)
// suggestedBpm = BPM จากคลิปไอเดียที่ผูกไว้ (ถ้ามี) / จำค่า BPM ล่าสุดของแต่ละเพลงไว้ในเครื่อง
export default function Metronome({ storageKey, suggestedBpm }) {
  const [bpm, setBpm] = useState(() => {
    try {
      return Number(localStorage.getItem(storageKey)) || Math.round(suggestedBpm || 100)
    } catch {
      return Math.round(suggestedBpm || 100)
    }
  })
  const [running, setRunning] = useState(false)
  const [beat, setBeat] = useState(-1)
  const [metronome] = useState(createMetronome)
  const [tapper] = useState(createTapTempo)

  // ออกจากหน้า = หยุดและคืนเสียง
  useEffect(() => () => metronome.close(), [metronome])

  function changeBpm(value) {
    const next = Math.max(MIN_BPM, Math.min(MAX_BPM, Math.round(value)))
    setBpm(next)
    metronome.setBpm(next)
    try {
      localStorage.setItem(storageKey, String(next))
    } catch {
      // จำไม่ได้ก็ไม่เป็นไร
    }
  }

  function toggle() {
    if (running) {
      metronome.stop()
      setRunning(false)
      setBeat(-1)
      return
    }
    metronome.start({ bpm, onBeat: setBeat })
    setRunning(true)
  }

  return (
    <div className="rounded-xl bg-neutral-900 p-3">
      <div className="flex items-center gap-2">
        <button onClick={toggle} className={`rounded-full px-4 py-2 text-sm font-medium ${running ? 'bg-red-600' : 'bg-neutral-100 text-neutral-900'}`}>
          {running ? '■ หยุดเมโทรนอม' : '▶ เมโทรนอม'}
        </button>
        {/* ไฟ 4 ดวงตามจังหวะ ดวงแรก = ต้นห้อง */}
        <div className="flex gap-1" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={`size-2.5 rounded-full ${beat === i ? (i === 0 ? 'bg-red-500' : 'bg-neutral-100') : 'bg-neutral-700'}`} />
          ))}
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button onClick={() => changeBpm(bpm - 1)} className={chip} aria-label="ช้าลง">
          −
        </button>
        <span className="w-16 text-center font-semibold tabular-nums">{bpm} BPM</span>
        <button onClick={() => changeBpm(bpm + 1)} className={chip} aria-label="เร็วขึ้น">
          +
        </button>
        <button
          onPointerDown={() => {
            const { bpm: tapped } = tapper.tap()
            if (tapped) changeBpm(tapped)
          }}
          className={`${chip} select-none`}
        >
          แตะตามจังหวะ
        </button>
        {suggestedBpm && Math.round(suggestedBpm) !== bpm && (
          <button onClick={() => changeBpm(suggestedBpm)} className={chip}>
            ใช้ {Math.round(suggestedBpm)} จากคลิปที่ผูก
          </button>
        )}
      </div>
      <p className="mt-2 text-xs text-neutral-500">ใส่หูฟังตอนอัด ไม่งั้นเสียงคลิกจะติดไปในไฟล์</p>
    </div>
  )
}
