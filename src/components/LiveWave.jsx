import { useEffect, useRef } from 'react'

const BAR = 3
const GAP = 3
const EVERY_MS = 60 // แท่งใหม่ทุกกี่มิลลิวินาที

// คลื่นเสียงสดระหว่างอัด: แท่งใหม่เข้าทางขวา ของเก่าไหลไปทางซ้าย = เห็นว่าไมค์รับเสียงอยู่จริง
// วาดบน canvas ตรงๆ ไม่ผ่าน state (ไม่ต้องให้ React วาดใหม่ 60 ครั้ง/วินาที)
// getLevel() = ความดังตอนนี้ 0–1
export default function LiveWave({ getLevel, className = '' }) {
  const canvasRef = useRef(null)
  const getLevelRef = useRef(getLevel)
  useEffect(() => {
    getLevelRef.current = getLevel
  })

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const color = getComputedStyle(canvas).color
    const levels = []
    let frame = 0
    let last = 0
    let peak = 0

    function draw(now) {
      frame = requestAnimationFrame(draw)
      peak = Math.max(peak, getLevelRef.current())
      if (now - last < EVERY_MS) return
      last = now
      levels.push(peak)
      peak = 0

      const dpr = window.devicePixelRatio || 1
      const { clientWidth: width, clientHeight: height } = canvas
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr)
        canvas.height = Math.round(height * dpr)
      }
      const fit = Math.ceil(width / (BAR + GAP))
      if (levels.length > fit) levels.splice(0, levels.length - fit)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)
      ctx.fillStyle = color
      // ช่วงที่ยังไม่มีเสียง (เพิ่งเริ่มอัด) = จุดจางๆ เป็นเส้นรอ
      ctx.globalAlpha = 0.2
      for (let i = levels.length + 1; i <= fit; i++) ctx.fillRect(width - i * (BAR + GAP), height / 2 - 1, BAR, 2)
      levels.forEach((level, i) => {
        const x = width - (levels.length - i) * (BAR + GAP)
        const h = Math.max(BAR, Math.sqrt(level) * height)
        ctx.globalAlpha = 0.35 + 0.65 * (i / levels.length)
        ctx.beginPath()
        ctx.roundRect?.(x, (height - h) / 2, BAR, h, BAR / 2)
        if (!ctx.roundRect) ctx.rect(x, (height - h) / 2, BAR, h)
        ctx.fill()
      })
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [])

  return <canvas ref={canvasRef} aria-hidden="true" className={`block w-full text-red-400 ${className}`} />
}
