import { useEffect, useRef } from 'react'
import { useTheme } from '../lib/theme'
import { docPages, drawPaper, drawStrokes, isPageEmpty, normalizeDoc, PAGE_WIDTH } from '../lib/handwriting'

// ซูมเข้ามุมซ้ายบนของหน้า ลายมือในรูปเล็กจะได้พอเห็นเป็นตัว
const ZOOM = 1.5

// รูปย่อหน้าเนื้อเพลงบนการ์ดเพลง (หน้าแรกที่เขียนแล้ว) จำเพลงจากลายมือได้เลย ไม่ต้องอ่านชื่อ
// ยังไม่ได้เขียนด้วยมือ แต่มีโน้ตที่พิมพ์ไว้ (notes) = โชว์โน้ตแทน
export default function PagePreview({ handwriting, notes, className = '' }) {
  const canvasRef = useRef(null)
  const paper = useTheme()
  const written = docPages(normalizeDoc(handwriting)).some((p) => !isPageEmpty(p))

  useEffect(() => {
    const canvas = canvasRef.current
    function draw() {
      const { clientWidth: width, clientHeight: height } = canvas
      if (!width) return
      const dpr = window.devicePixelRatio || 1
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      const ctx = canvas.getContext('2d')
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const scale = (width / PAGE_WIDTH) * ZOOM
      const page = docPages(normalizeDoc(handwriting)).find((p) => !isPageEmpty(p))
      drawPaper(ctx, width, height, scale, paper)
      if (page) drawStrokes(ctx, page.strokes, scale, { texts: page.texts, paper })
    }
    draw()
    const observer = new ResizeObserver(draw)
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [handwriting, paper])

  return (
    <span aria-hidden="true" className={`relative block w-full overflow-hidden ${className}`}>
      <canvas ref={canvasRef} className="absolute inset-0 size-full" />
      {!written && notes?.trim() && <span className="absolute inset-0 p-3 text-xs leading-relaxed break-words whitespace-pre-line text-neutral-300">{notes.trim().slice(0, 240)}</span>}
    </span>
  )
}
