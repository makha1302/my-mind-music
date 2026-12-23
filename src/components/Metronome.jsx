import { useEffect, useState } from 'react'
import { createMetronome } from '../lib/metronome'
import { createTapTempo } from '../lib/tapTempo'
import Icon from './Icon'
import PlayButton from './PlayButton'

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

  const step = 'flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-neutral-800 active:bg-neutral-700'
  return (
    <div className="panel p-3">
      <div className="flex items-center gap-3">
        <PlayButton playing={running} onClick={toggle} label={running ? 'หยุดเมโทรนอม' : 'เปิดเมโทรนอม'} />
        <div className="min-w-0 flex-1">
          <p className="label">เมโทรนอม</p>
          {/* ไฟ 4 ดวงตามจังหวะ ดวงแรก = ต้นห้อง */}
          <div className="mt-1.5 flex max-w-40 gap-1.5" aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={`h-2 flex-1 rounded-full ${beat === i ? (i === 0 ? 'bg-amber-400' : 'bg-neutral-100') : 'bg-neutral-700'}`} />
            ))}
          </div>
        </div>
        <button onClick={() => changeBpm(bpm - 1)} className={step} aria-label="ช้าลง">
          <Icon name="minus" />
        </button>
        <p className="w-10 text-center leading-tight font-semibold tabular-nums">
          {bpm}
          <span className="block text-xs font-normal text-neutral-400">BPM</span>
        </p>
        <button onClick={() => changeBpm(bpm + 1)} className={step} aria-label="เร็วขึ้น">
          <Icon name="plus" />
        </button>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          onPointerDown={() => {
            const { bpm: tapped } = tapper.tap()
            if (tapped) changeBpm(tapped)
          }}
          className="btn btn-sm flex-1 select-none"
        >
          แตะตามจังหวะ
        </button>
        {suggestedBpm && Math.round(suggestedBpm) !== bpm && (
          <button onClick={() => changeBpm(suggestedBpm)} className="btn btn-sm flex-1">
            ใช้ {Math.round(suggestedBpm)} จากคลิปที่ผูก
          </button>
        )}
      </div>
      <p className="mt-2 text-xs text-neutral-400">ใส่หูฟังตอนอัด ไม่งั้นเสียงคลิกจะติดไปในไฟล์</p>
    </div>
  )
}
