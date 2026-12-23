import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { formatDuration } from '../lib/format'
import { usePeaks } from '../lib/peaks'

const HEIGHT = 28
const STEP = 4 // ความกว้างแท่ง + ช่องว่าง (หน่วยใน viewBox)
const FLAT = Array(72).fill(0)

// แท่งทั้งหมดรวมเป็น path เดียว (รายการยาวๆ จะได้ไม่มี element เป็นพัน)
function barsPath(peaks) {
  return peaks
    .map((peak, i) => {
      const h = Math.max(2, (peak / 100) * HEIGHT)
      return `M${i * STEP + 0.75} ${((HEIGHT - h) / 2).toFixed(1)}h2.5v${h.toFixed(1)}h-2.5z`
    })
    .join('')
}

// คลื่นเสียงของคลิปในรายการ ตอนเล่นกลายเป็นแถบลากหาตำแหน่ง (แตะ/ลากบนคลื่นได้เลย)
// position = วินาทีที่เล่นอยู่ (null = ไม่ได้เล่น), getTime() = เวลาละเอียดไว้เลื่อนหัวอ่านให้ลื่น, ready = มีไฟล์เสียงในเครื่อง, color = สีคีย์
export default function Waveform({ id, ready, duration, position = null, getTime, onSeek, color }) {
  const boxRef = useRef(null)
  const clipId = useId()
  const [visible, setVisible] = useState(false)

  // เลื่อนมาถึงแถวนี้ครั้งแรก ค่อยไปทำ/โหลดคลื่น
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        setVisible(true)
        observer.disconnect()
      },
      { rootMargin: '200px' },
    )
    observer.observe(boxRef.current)
    return () => observer.disconnect()
  }, [])

  const peaks = usePeaks(id, { ready, visible }) ?? FLAT
  const path = barsPath(peaks)
  const width = peaks.length * STEP
  const playing = position != null
  // ใช้ความยาวที่จดไว้ตอนอัด (ไฟล์ webm จากบางเครื่องไม่บอกความยาวในตัวไฟล์)
  const max = Math.max(duration || 0, position ?? 0, 0.1)

  // หัวอ่าน + ส่วนที่เล่นไปแล้ว: เลื่อนทุกเฟรมตรงๆ ไม่ผ่าน state (position มาแค่ราว 4 ครั้ง/วินาที หัวอ่านจะกระตุก)
  const playedRef = useRef(null)
  const headRef = useRef(null)
  const getTimeRef = useRef(getTime)
  useEffect(() => {
    getTimeRef.current = getTime
  })
  useLayoutEffect(() => {
    if (!playing) return
    let frame = 0
    function move() {
      const part = Math.min(1, (getTimeRef.current?.() ?? 0) / max)
      playedRef.current?.setAttribute('width', part * width)
      if (headRef.current) headRef.current.style.left = `${part * 100}%`
      frame = requestAnimationFrame(move)
    }
    move()
    return () => cancelAnimationFrame(frame)
    // position อยู่ในนี้ด้วย: เบราว์เซอร์พักเฟรมไว้ (ประหยัดแบต/ซ่อนหน้าต่าง) หัวอ่านก็ยังตามทัน
  }, [playing, position, max, width])

  return (
    <div ref={boxRef} className="relative mt-1 h-7" style={{ color: color ?? 'var(--color-neutral-400)' }}>
      <svg viewBox={`0 0 ${width} ${HEIGHT}`} preserveAspectRatio="none" className="size-full fill-current" aria-hidden="true">
        <path d={path} opacity={playing ? 0.3 : 0.6} />
        {playing && (
          <>
            <clipPath id={clipId}>
              <rect ref={playedRef} width={0} height={HEIGHT} />
            </clipPath>
            <path d={path} clipPath={`url(#${clipId})`} />
          </>
        )}
      </svg>
      {playing && (
        <input
          type="range"
          min={0}
          max={max}
          step={0.1}
          value={Math.min(position, max)}
          onChange={(event) => onSeek(Number(event.target.value))}
          aria-label="ตำแหน่งที่เล่น"
          aria-valuetext={formatDuration(position)}
          // มองไม่เห็นแต่รับการแตะ/ลาก/ลูกศรแทนคลื่น สูงกว่าคลื่นนิดหนึ่งให้นิ้วโดนง่าย
          className="absolute -inset-y-2 left-0 h-11 w-full cursor-pointer opacity-0"
        />
      )}
      {playing && (
        <span ref={headRef} aria-hidden="true" className="pointer-events-none absolute inset-y-0 w-0.5 rounded bg-neutral-100" />
      )}
    </div>
  )
}
