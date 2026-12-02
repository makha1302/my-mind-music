import { useEffect, useRef, useState } from 'react'
import { formatDuration } from '../lib/format'
import { startRecording } from '../lib/recorder'

// ปุ่มอัด/หยุด ใหญ่ๆ อยู่ล่างจอ ให้กดด้วยนิ้วโป้งได้ตอนถือมือเดียว
// ห้องไอเดียใช้แบบตั้งต้น / หน้าโปรเจกต์ส่ง kind="vocal" + projectId มา (อัดเสียงร้องเข้าโปรเจกต์)
// hotkey = กด Space บนคีย์บอร์ดเพื่อเริ่ม/หยุดอัด (เปิดเฉพาะหน้าตะกร้า จะได้ไม่ชนกับการพิมพ์ที่อื่น)
export default function RecordButton({ kind = 'clip', projectId, compact = false, hotkey = false }) {
  // 'idle' | 'starting' | 'recording' | 'stopping'
  const [state, setState] = useState('idle')
  const [elapsed, setElapsed] = useState(0)
  const [error, setError] = useState('')
  // ตัวควบคุมการอัดไม่ต้องเอาไปวาดบนจอ เลยเก็บใน ref แทน state
  const recordingRef = useRef(null)
  // วงแหวนความดังรอบปุ่ม: ขยับทุกเฟรมด้วย ref ตรงๆ ไม่ผ่าน state (ไม่ต้องให้ React วาดใหม่ 60 ครั้ง/วินาที)
  const ringRef = useRef(null)

  // ตัวจับเวลาบนปุ่ม อัปเดตเฉพาะตอนกำลังอัด
  useEffect(() => {
    if (state !== 'recording') return
    const startedAt = recordingRef.current.startedAt
    const timer = setInterval(() => setElapsed((performance.now() - startedAt) / 1000), 200)
    return () => clearInterval(timer)
  }, [state])

  useEffect(() => {
    if (state !== 'recording') return
    let frame = 0
    let smooth = 0
    const tick = () => {
      const level = recordingRef.current?.level?.() ?? 0
      // ขึ้นเร็ว ลงช้า ตาจะได้ทันเห็น
      smooth = level > smooth ? level : smooth * 0.9 + level * 0.1
      if (ringRef.current) {
        ringRef.current.style.transform = `scale(${1 + smooth * 0.45})`
        ringRef.current.style.opacity = String(0.15 + smooth * 0.6)
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [state])

  // ออกจากหน้านี้ระหว่างอัด (สลับแท็บในเพลง / กดกลับ) → หยุดและเก็บคลิปเลย
  // ไม่งั้นไมค์อัดต่อเงียบๆ โดยไม่มีปุ่มให้กดหยุด
  useEffect(
    () => () => {
      recordingRef.current?.stop()
    },
    [],
  )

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

    setState('starting')
    try {
      recordingRef.current = await startRecording({
        kind,
        projectId,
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
      setState('recording')
    } catch (err) {
      setError(err.name === 'NotAllowedError' ? 'ยังไม่ได้อนุญาตให้ใช้ไมค์' : err.message || String(err))
      setState('idle')
    }
  }

  const isRecording = state === 'recording'
  const busy = state === 'starting' || state === 'stopping'

  return (
    <div className={`flex items-center ${compact ? 'gap-3' : 'flex-col gap-3'}`}>
      <p className="h-6 font-mono text-lg tabular-nums text-red-400">
        {isRecording && formatDuration(elapsed)}
      </p>
      <div className="relative">
        {/* วงแหวนขยายตามเสียงที่เข้าไมค์ = ไมค์รับเสียงอยู่จริง */}
        {isRecording && (
          <span
            ref={ringRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full bg-red-500 opacity-20 transition-transform duration-75"
          />
        )}
        <button
          onClick={handleClick}
          disabled={busy}
          aria-label={isRecording ? 'หยุดอัด' : 'อัดเสียง'}
          className={`relative flex ${compact ? 'size-16' : 'size-24'} items-center justify-center rounded-full bg-red-600 shadow-lg transition active:scale-95 disabled:opacity-50`}
        >
          {/* วงกลม = อัด, สี่เหลี่ยม = หยุด เหมือนเครื่องอัดทั่วไป */}
          <span className={`${compact ? 'size-6' : 'size-8'} bg-white ${isRecording ? 'rounded-md' : 'rounded-full'}`} />
        </button>
      </div>
      <p className="h-5 text-sm text-neutral-400">{error}</p>
    </div>
  )
}
