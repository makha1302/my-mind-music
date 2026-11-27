import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  addPoint,
  drawPaper,
  drawStroke,
  drawStrokes,
  HIGHLIGHTER,
  normalizeDoc,
  PAGE_WIDTH,
  pageHeight,
  PEN_COLORS,
  PEN_SIZES,
  strokeHit,
} from '../lib/handwriting'

// กระดาษเขียนเนื้อเพลงด้วยปากกา (SPEC 4.1) รองรับแรงกดของ Apple Pencil
// - ปากกา/เมาส์ = เขียนเสมอ
// - นิ้ว = เลื่อนหน้า (กันฝ่ามือไปโดนแล้วเป็นเส้น) เว้นแต่เปิด "เขียนด้วยนิ้ว" (ไว้ใช้บนมือถือที่ไม่มีปากกา)
// - ยางลบ = ลบทั้งเส้นที่ลากผ่าน, ย้อนกลับ/ทำซ้ำได้
// เซฟเองหลังหยุดเขียน 1 วินาที และตอนออกจากหน้า (value/onChange เป็นเอกสารลายมือ ดู lib/handwriting.js)

const SAVE_DELAY = 1000
const ERASER_RADIUS = 14
const ZOOMS = [1, 1.5, 2]
const ZOOM_KEY = 'handwritingZoom'

function loadZoom() {
  try {
    const value = Number(localStorage.getItem(ZOOM_KEY))
    return ZOOMS.includes(value) ? value : 1
  } catch {
    return 1
  }
}

export default function HandwritingCanvas({ value, onChange }) {
  const wrapRef = useRef(null)
  const canvasRef = useRef(null)
  // เส้นทั้งหมด + ประวัติ undo/redo เก็บใน ref (เปลี่ยนทุกครั้งที่ลากปากกา ไม่ต้องให้ React วาดใหม่)
  const docRef = useRef(normalizeDoc(value))
  const undoRef = useRef([])
  const redoRef = useRef([])
  const activeRef = useRef(null) // { pointerId, stroke } ระหว่างเขียน / { pointerId, erased } ระหว่างลบ
  const penSeenRef = useRef(false)
  const dirtyRef = useRef(false)
  const saveTimerRef = useRef(null)
  const scaleRef = useRef(1)

  const [tool, setTool] = useState('pen')
  const [color, setColor] = useState(PEN_COLORS[0])
  const [size, setSize] = useState('thin')
  const [fingerDraw, setFingerDraw] = useState(false)
  // ซูม (จำไว้ในเครื่องนี้): กระดาษกว้างขึ้น เลื่อนซ้ายขวาได้ เขียนตัวเล็กๆ ได้ละเอียดขึ้น
  const [zoom, setZoom] = useState(loadZoom)
  const sizeRef = useRef({ width: 0, height: 0 })
  // เปลี่ยนเลขนี้ = ให้วาดใหม่ทั้งหน้า / ปุ่ม undo/redo กดได้ไหม (เก็บเป็น state ปุ่มจะได้อัปเดตตาม)
  const [version, setVersion] = useState(0)
  const [history, setHistory] = useState({ canUndo: false, canRedo: false })
  const [penSeen, setPenSeen] = useState(false)
  const bump = () => {
    setVersion((v) => v + 1)
    setHistory({ canUndo: undoRef.current.length > 0, canRedo: redoRef.current.length > 0 })
  }

  const save = useCallback(() => {
    clearTimeout(saveTimerRef.current)
    if (!dirtyRef.current) return
    dirtyRef.current = false
    docRef.current = { ...docRef.current, rev: crypto.randomUUID() }
    onChange(docRef.current)
  }, [onChange])

  function scheduleSave() {
    dirtyRef.current = true
    clearTimeout(saveTimerRef.current)
    saveTimerRef.current = setTimeout(save, SAVE_DELAY)
  }

  // ลายมือเปลี่ยนจากข้างนอก (ซิงก์จากอีกเครื่อง) และเราไม่ได้กำลังเขียนค้างอยู่ → ใช้ของใหม่
  useEffect(() => {
    const incoming = normalizeDoc(value)
    if (incoming.rev && incoming.rev === docRef.current.rev) return
    if (dirtyRef.current || activeRef.current) return
    docRef.current = incoming
    undoRef.current = []
    redoRef.current = []
    bump()
  }, [value])

  // ออกจากหน้า / สลับแอป → เซฟทันที ไม่รอ 1 วินาที
  useEffect(() => {
    const onHide = () => document.visibilityState === 'hidden' && save()
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', save)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', save)
      save()
    }
  }, [save])

  // วาดเส้นทั้งหมดใหม่บนกระดาษขนาดเดิม (เร็ว ไม่จองหน่วยความจำ canvas ใหม่)
  // extra = เส้นที่กำลังลากอยู่ (ไฮไลต์ต้องวาดใหม่ทั้งหน้าทุกครั้งที่ขยับ ไม่งั้นรอยต่อจะเข้ม)
  const paint = useCallback((extra) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const { width, height } = sizeRef.current
    const ctx = canvas.getContext('2d')
    drawPaper(ctx, width, height, scaleRef.current)
    drawStrokes(ctx, extra ? [...docRef.current.strokes, extra] : docRef.current.strokes, scaleRef.current)
  }, [])

  // ปรับขนาดกระดาษตามจอ แล้ววาดใหม่: ตอนเปิด, ตอนจอเปลี่ยนขนาด/ซูม, ตอน undo/redo/ลบ
  const redraw = useCallback(() => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    if (!canvas || !wrap) return
    const cssWidth = wrap.clientWidth
    const scale = cssWidth / PAGE_WIDTH
    scaleRef.current = scale
    const cssHeight = pageHeight(docRef.current.strokes) * scale
    const dpr = window.devicePixelRatio || 1
    if (sizeRef.current.width !== cssWidth || sizeRef.current.height !== cssHeight) {
      canvas.style.width = `${cssWidth}px`
      canvas.style.height = `${cssHeight}px`
      canvas.width = Math.round(cssWidth * dpr)
      canvas.height = Math.round(cssHeight * dpr)
      canvas.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0)
      sizeRef.current = { width: cssWidth, height: cssHeight }
    }
    paint()
  }, [paint])

  // วาดใหม่เมื่อเส้นเปลี่ยน และเมื่อเปลี่ยนซูม (ไม่รอ ResizeObserver ซึ่งบางเครื่องยิงช้า/ไม่ยิงตอนกระดาษหด)
  useLayoutEffect(() => {
    redraw()
  }, [version, zoom, redraw])

  useEffect(() => {
    const observer = new ResizeObserver(() => redraw())
    observer.observe(wrapRef.current)
    return () => observer.disconnect()
  }, [redraw])

  // คีย์ลัดบนคอม/ไอแพดที่ต่อคีย์บอร์ด: Ctrl/⌘+Z = เลิกทำ, Ctrl/⌘+Shift+Z หรือ Ctrl+Y = ทำซ้ำ
  // เก็บฟังก์ชันล่าสุดไว้ใน ref เพราะ listener ผูกครั้งเดียว (ฟังก์ชัน undo/redo ใหม่ทุกครั้งที่วาด)
  const shortcutsRef = useRef({})
  useEffect(() => {
    shortcutsRef.current = { undo, redo }
  })
  useEffect(() => {
    function onKey(event) {
      // กำลังพิมพ์ในช่องข้อความอยู่ = ไม่แย่ง (เช่นแก้ชื่อเพลง)
      if (event.target.closest?.('input, textarea, [contenteditable="true"]')) return
      if (!(event.ctrlKey || event.metaKey)) return
      const key = event.key.toLowerCase()
      if (key === 'z' && !event.shiftKey) shortcutsRef.current.undo()
      else if ((key === 'z' && event.shiftKey) || key === 'y') shortcutsRef.current.redo()
      else return
      event.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // iPad: Apple Pencil ทำให้หน้าเลื่อนได้ ถ้าไม่ห้าม (touch-action ห้ามแค่นิ้ว) เลยดัก touch ที่เป็นปากกา (stylus) เอง
  useEffect(() => {
    const canvas = canvasRef.current
    function onTouch(event) {
      const stylus = [...event.touches].some((touch) => touch.touchType === 'stylus')
      if (stylus || fingerDraw) event.preventDefault()
    }
    canvas.addEventListener('touchstart', onTouch, { passive: false })
    canvas.addEventListener('touchmove', onTouch, { passive: false })
    return () => {
      canvas.removeEventListener('touchstart', onTouch)
      canvas.removeEventListener('touchmove', onTouch)
    }
  }, [fingerDraw])

  function toPage(event) {
    const rect = canvasRef.current.getBoundingClientRect()
    const scale = scaleRef.current
    // นิ้ว/เมาส์ไม่มีแรงกด (บางเครื่องส่ง 0 หรือ 0.5) ใช้ 0.5 คงที่
    const pressure = event.pointerType === 'pen' && event.pressure > 0 ? event.pressure : 0.5
    return { x: (event.clientX - rect.left) / scale, y: (event.clientY - rect.top) / scale, pressure }
  }

  function allowed(event) {
    if (event.pointerType === 'pen') {
      if (!penSeenRef.current) {
        penSeenRef.current = true
        setPenSeen(true)
      }
      return true
    }
    if (event.pointerType === 'touch') return fingerDraw
    return event.button === 0 // เมาส์ปุ่มซ้าย
  }

  // จดการลบแบบ "ทีละเส้นตามลำดับ": index = ตำแหน่งของเส้นนั้นในอาร์เรย์ ณ ตอนที่ถูกลบ (หลังลบเส้นก่อนหน้าแล้ว)
  // ตอนเลิกทำ ใส่คืนย้อนลำดับ เส้นจะกลับไปอยู่ชั้นเดิม (เส้นที่วาดทีหลังทับเส้นก่อนเหมือนเดิม)
  function eraseAt(x, y) {
    const strokes = docRef.current.strokes
    const kept = []
    let changed = false
    strokes.forEach((stroke) => {
      if (strokeHit(stroke, x, y, ERASER_RADIUS)) {
        activeRef.current.erased.push({ index: kept.length, stroke })
        changed = true
      } else kept.push(stroke)
    })
    if (changed) {
      docRef.current = { ...docRef.current, strokes: kept }
      bump()
    }
  }

  function onPointerDown(event) {
    if (activeRef.current || !allowed(event)) return
    // กระดาษยังไม่มีขนาด (เช่นหน้ายังไม่โชว์) → ยังเขียนไม่ได้ ไม่งั้นพิกัดจะเป็นค่าเสีย
    if (!(scaleRef.current > 0)) redraw()
    if (!(scaleRef.current > 0)) return
    event.preventDefault()
    // จับ pointer ไว้ ลากเลยขอบกระดาษก็ยังเป็นเส้นเดียวกัน (บางกรณีจับไม่ได้ ก็เขียนต่อได้ปกติ)
    try {
      canvasRef.current.setPointerCapture(event.pointerId)
    } catch {
      // ไม่เป็นไร
    }
    const { x, y, pressure } = toPage(event)
    if (tool === 'eraser') {
      activeRef.current = { pointerId: event.pointerId, erased: [] }
      eraseAt(x, y)
      return
    }
    const stroke =
      tool === 'highlighter' ? { c: HIGHLIGHTER.c, w: HIGHLIGHTER.w, h: 1, p: [] } : { c: color, w: PEN_SIZES[size], p: [] }
    addPoint(stroke, x, y, pressure)
    activeRef.current = { pointerId: event.pointerId, stroke }
    if (stroke.h) paint(stroke)
    else drawStroke(canvasRef.current.getContext('2d'), stroke, scaleRef.current)
  }

  function onPointerMove(event) {
    const active = activeRef.current
    if (!active || active.pointerId !== event.pointerId) return
    event.preventDefault()
    // เบราว์เซอร์รวบหลายจุดเป็น event เดียวตอนเครื่องช้า ขอจุดที่ถูกรวบมาด้วย เส้นจะไม่หยัก
    const events = event.getCoalescedEvents?.() ?? [event]
    if (active.erased) {
      for (const e of events) {
        const { x, y } = toPage(e)
        eraseAt(x, y)
      }
      return
    }
    const ctx = canvasRef.current.getContext('2d')
    const before = active.stroke.p.length / 3
    for (const e of events) {
      const { x, y, pressure } = toPage(e)
      addPoint(active.stroke, x, y, pressure)
    }
    if (active.stroke.h) paint(active.stroke)
    else drawStroke(ctx, active.stroke, scaleRef.current, Math.max(1, before - 1))
  }

  function onPointerUp(event) {
    const active = activeRef.current
    if (!active || active.pointerId !== event.pointerId) return
    activeRef.current = null
    if (active.erased) {
      if (active.erased.length) {
        undoRef.current.push({ type: 'erase', items: active.erased })
        redoRef.current = []
        scheduleSave()
        bump()
      }
      return
    }
    docRef.current = { ...docRef.current, strokes: [...docRef.current.strokes, active.stroke] }
    undoRef.current.push({ type: 'add', stroke: active.stroke })
    redoRef.current = []
    scheduleSave()
    // หน้ายาวขึ้นถ้าเขียนใกล้ขอบล่าง
    bump()
  }

  function undo() {
    const action = undoRef.current.pop()
    if (!action) return
    const strokes = [...docRef.current.strokes]
    if (action.type === 'add') strokes.splice(strokes.lastIndexOf(action.stroke), 1)
    else for (const { index, stroke } of [...action.items].reverse()) strokes.splice(index, 0, stroke)
    docRef.current = { ...docRef.current, strokes }
    redoRef.current.push(action)
    scheduleSave()
    bump()
  }

  function redo() {
    const action = redoRef.current.pop()
    if (!action) return
    let strokes = [...docRef.current.strokes]
    if (action.type === 'add') strokes.push(action.stroke)
    else {
      const removed = new Set(action.items.map((item) => item.stroke))
      strokes = strokes.filter((stroke) => !removed.has(stroke))
    }
    docRef.current = { ...docRef.current, strokes }
    undoRef.current.push(action)
    scheduleSave()
    bump()
  }

  function clearAll() {
    if (docRef.current.strokes.length === 0) return
    if (!window.confirm('ลบลายมือทั้งหน้า? (กดย้อนกลับได้)')) return
    // ล้างทั้งหน้า = ลบเส้นแรกออกซ้ำๆ (index 0 ทุกครั้ง) ใช้กติกาเดียวกับยางลบ
    undoRef.current.push({ type: 'erase', items: docRef.current.strokes.map((stroke) => ({ index: 0, stroke })) })
    redoRef.current = []
    docRef.current = { ...docRef.current, strokes: [] }
    scheduleSave()
    bump()
  }

  const toolButton = (active) =>
    `flex h-9 min-w-9 items-center justify-center rounded-full px-2 text-sm ${active ? 'bg-neutral-100 text-neutral-900' : 'bg-neutral-800 active:bg-neutral-700'}`

  return (
    <div className="flex flex-col">
      {/* แถบเครื่องมือ ติดอยู่ด้านบนตอนเลื่อนหน้า */}
      <div className="sticky top-0 z-[5] flex flex-wrap items-center gap-2 bg-neutral-950/95 py-2 backdrop-blur">
        {PEN_COLORS.map((c) => (
          <button
            key={c}
            onClick={() => {
              setTool('pen')
              setColor(c)
            }}
            aria-label={`ปากกาสี ${c}`}
            className={`size-8 rounded-full ring-2 ${tool === 'pen' && color === c ? 'ring-neutral-100' : 'ring-transparent'}`}
            style={{ backgroundColor: c }}
          />
        ))}
        <button onClick={() => setSize(size === 'thin' ? 'thick' : 'thin')} className={toolButton(false)} aria-label="ความหนาเส้น">
          {size === 'thin' ? 'เส้นบาง' : 'เส้นหนา'}
        </button>
        <button onClick={() => setTool(tool === 'highlighter' ? 'pen' : 'highlighter')} className={toolButton(tool === 'highlighter')}>
          ไฮไลต์
        </button>
        <button onClick={() => setTool(tool === 'eraser' ? 'pen' : 'eraser')} className={toolButton(tool === 'eraser')}>
          ยางลบ
        </button>
        <button onClick={undo} disabled={!history.canUndo} className={`${toolButton(false)} disabled:opacity-30`} aria-label="เลิกทำ">
          ↶
        </button>
        <button onClick={redo} disabled={!history.canRedo} className={`${toolButton(false)} disabled:opacity-30`} aria-label="ทำซ้ำ">
          ↷
        </button>
        <button onClick={() => setFingerDraw((v) => !v)} className={toolButton(fingerDraw)}>
          {fingerDraw ? 'นิ้วเขียน' : 'นิ้วเลื่อน'}
        </button>
        <button
          onClick={() => {
            const next = ZOOMS[(ZOOMS.indexOf(zoom) + 1) % ZOOMS.length]
            setZoom(next)
            try {
              localStorage.setItem(ZOOM_KEY, String(next))
            } catch {
              // จำไม่ได้ก็ไม่เป็นไร
            }
          }}
          className={toolButton(zoom > 1)}
          aria-label="ซูม"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button onClick={clearAll} className={`${toolButton(false)} ml-auto`}>
          ล้างหน้า
        </button>
      </div>

      {/* ซูม = กระดาษกว้างกว่าจอ เลื่อนซ้ายขวาด้วยนิ้วได้ */}
      <div className="w-full overflow-x-auto rounded-xl bg-neutral-900">
        <div ref={wrapRef} style={{ width: `${zoom * 100}%` }}>
          <canvas
            ref={canvasRef}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            // นิ้วเลื่อนหน้าได้แนวตั้ง (ยกเว้นเปิดเขียนด้วยนิ้ว) ปากกาถูกดักแยกข้างบน
            style={{ touchAction: fingerDraw ? 'none' : zoom > 1 ? 'pan-x pan-y' : 'pan-y' }}
            className="block"
          />
        </div>
      </div>
      {!penSeen && (
        <p className="mt-2 text-xs text-neutral-500">ใช้ปากกาไอแพดเขียนได้เลย (มีแรงกด) · บนมือถือกด "นิ้วเลื่อน" ให้เป็น "นิ้วเขียน" ก่อน</p>
      )}
    </div>
  )
}
