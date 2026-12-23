import { useEffect, useRef, useState } from 'react'
import { formatDuration } from '../lib/format'
import { announcePlay } from '../lib/playback'
import { startRecording } from '../lib/recorder'
import LiveWave from './LiveWave'

// แท่นอัด: ปุ่มอัด/หยุดใหญ่ๆ + เวลา + คลื่นเสียงสดระหว่างอัด
// ห้องไอเดียใช้แบบตั้งต้น (มือถือ = ล่างจอ กดด้วยนิ้วโป้งได้ตอนถือมือเดียว, จอกว้าง = แผงขวา)
// หน้าโปรเจกต์ใช้ compact + kind="vocal" + projectId (แถวเดียว อัดเสียงร้องเข้าโปรเจกต์)
// side = ปุ่มข้างๆ ปุ่มอัด (หมดไอเดีย)
// hotkey = กด Space บนคีย์บอร์ดเพื่อเริ่ม/หยุดอัด (เปิดเฉพาะหน้าตะกร้า จะได้ไม่ชนกับการพิมพ์ที่อื่น)
export default function RecordButton({ kind = 'clip', projectId, compact = false, hotkey = false, side = null }) {
  // 'idle' | 'starting' | 'recording' | 'stopping'
  const [state, setState] = useState('idle')
  const [elapsed, setElapsed] = useState(0)
  const [error, setError] = useState('')
  // ตัวควบคุมการอัดไม่ต้องเอาไปวาดบนจอ เลยเก็บใน ref แทน state
  const recordingRef = useRef(null)

  // ตัวจับเวลาบนปุ่ม อัปเดตเฉพาะตอนกำลังอัด
  useEffect(() => {
    if (state !== 'recording') return
    const startedAt = recordingRef.current.startedAt
    const timer = setInterval(() => setElapsed((performance.now() - startedAt) / 1000), 200)
    return () => clearInterval(timer)
  }, [state])

  // ออกจากหน้านี้ระหว่างอัด (สลับแท็บในเพลง / กดกลับ) → หยุดและเก็บคลิปเลย
  // ไม่งั้นไมค์อัดต่อเงียบๆ โดยไม่มีปุ่มให้กดหยุด
  // goneRef = ออกไปตั้งแต่ยังรอกดอนุญาตไมค์ (ยังไม่มีอะไรให้หยุด) → ได้ไมค์มาแล้วไม่ต้องเริ่มอัด
  const goneRef = useRef(false)
  useEffect(() => {
    goneRef.current = false
    return () => {
      goneRef.current = true
      recordingRef.current?.stop()
    }
  }, [])

  // เก็บฟังก์ชันล่าสุดไว้ใน ref ให้ตัวฟังคีย์บอร์ด (ผูกครั้งเดียว) เรียกได้
  const clickRef = useRef(null)
  useEffect(() => {
    clickRef.current = handleClick
  })
  useEffect(() => {
    if (!hotkey) return
    function onKey(event) {
      // กดค้าง / กำลังโฟกัสปุ่มหรือช่องพิมพ์อยู่ = ไม่ยุ่ง (Space บนปุ่มคือกดปุ่มนั้นอยู่แล้ว)
      if (event.code !== 'Space' || event.repeat) return
      if (event.target.closest?.('input, textarea, button, select, [contenteditable="true"]')) return
      event.preventDefault()
      clickRef.current?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [hotkey])

  async function handleClick() {
    setError('')

    if (state === 'recording') {
      setState('stopping')
      await recordingRef.current.stop()
      return
    }

    // ห้องไอเดีย: หยุดคลิปที่เล่นอยู่ ไม่ให้เสียงลำโพงเข้าไปในคลิปใหม่
    // (เสียงร้องในเพลงไม่หยุดให้ อาจตั้งใจฟัง take เก่าแล้วร้องประสาน)
    if (kind === 'clip') announcePlay(null)
    setState('starting')
    try {
      const recording = await startRecording({
        kind,
        projectId,
        cancelled: () => goneRef.current,
        // ถูกเรียกทั้งตอนกดหยุดเอง และตอนการอัดถูกตัดจากภายนอก
        onStop: (stopError) => {
          recordingRef.current = null
          setElapsed(0)
          setState('idle')
          if (stopError) {
            setError(
              stopError.name === 'QuotaExceededError'
                ? 'ที่เก็บในเครื่องเต็ม เสียงบางช่วงอาจไม่ครบ'
                : 'เก็บเสียงไม่ครบ ลองเปิดแอปใหม่ (แอปจะกู้ส่วนที่อัดได้ให้)',
            )
          }
        },
      })
      if (!recording) return
      recordingRef.current = recording
      // ออกจากหน้าไปพอดีตอนกำลังเริ่ม → หยุดและเก็บเลย
      if (goneRef.current) recording.stop()
      else setState('recording')
    } catch (err) {
      setError(err.name === 'NotAllowedError' ? 'ยังไม่ได้อนุญาตให้ใช้ไมค์' : err.message || String(err))
      setState('idle')
    }
  }

  const isRecording = state === 'recording'
  const busy = state === 'starting' || state === 'stopping'

  const button = (
    <button
      onClick={handleClick}
      disabled={busy}
      aria-label={isRecording ? 'หยุดอัด' : 'อัดเสียง'}
      className={`flex ${compact ? 'size-14' : 'size-22 md:size-28'} shrink-0 items-center justify-center rounded-full bg-red-600 ring-4 ring-red-600/25 transition active:scale-95 active:bg-red-700 disabled:opacity-50`}
    >
      {/* วงกลม = อัด, สี่เหลี่ยม = หยุด เหมือนเครื่องอัดทั่วไป */}
      <span className={`${compact ? 'size-5' : 'size-8'} bg-white transition-[border-radius] ${isRecording ? 'rounded-md' : 'rounded-[50%]'}`} />
    </button>
  )
  const time = <span className="tabular-nums">{formatDuration(elapsed)}</span>
  const wave = (className) => <LiveWave getLevel={() => recordingRef.current?.level?.() ?? 0} className={className} />
  const problem = error && (
    <p role="alert" className="text-sm text-amber-400">
      {error}
    </p>
  )

  if (compact) {
    return (
      <div className="panel flex items-center gap-4 p-3">
        {button}
        <div className="min-w-0 flex-1">
          {isRecording ? (
            <div className="flex items-center gap-3">
              <span className="text-lg font-semibold text-red-400">{time}</span>
              {wave('h-10')}
            </div>
          ) : (
            problem || <p className="text-sm text-neutral-400">กดเพื่ออัดเสียงร้อง</p>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="flex w-full flex-col gap-3 md:gap-8">
      {isRecording && (
        <div className="md:order-first">
          {wave('h-14 md:h-28')}
          <p className="mt-1 hidden text-center font-display text-5xl font-semibold md:block">{time}</p>
        </div>
      )}
      {problem && <div className="text-center">{problem}</div>}
      {/* 3 ช่อง: เวลา | ปุ่มอัด (กลาง) | หมดไอเดีย (ขวา ใกล้นิ้วโป้งมือขวา) จอกว้าง = เรียงลงมา */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4 md:grid-cols-1 md:justify-items-center md:gap-8">
        <p className="font-display text-3xl font-semibold md:hidden">{isRecording && time}</p>
        {button}
        <div className="flex justify-end md:min-h-11">{side}</div>
      </div>
      {hotkey && (
        // บอกคีย์ลัดเฉพาะเครื่องที่มีเมาส์ (คอม)
        <p className="hidden text-center text-sm text-neutral-500 md:pointer-fine:block">กด Space เพื่อ{isRecording ? 'หยุด' : 'อัด'}</p>
      )}
    </div>
  )
}
