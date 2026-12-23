import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  addPoint,
  drawPaper,
  drawStroke,
  drawStrokes,
  eraseStrokePart,
  FLUSH_EVENT,
  HIGHLIGHTER,
  normalizeDoc,
  PAGE_WIDTH,
  pageHeight,
  PEN_SIZES,
  strokeHit,
  TEXT_FONT,
  LINE_GAP,
  moveText,
  snapTextTop,
  TEXT_SIZE,
  textHit,
} from '../lib/handwriting'
import { askConfirm } from '../lib/confirm'
import { INK, inkOn, loadPens, savePens } from '../lib/ink'
import { useTheme } from '../lib/theme'
import ColorSheet from './ColorSheet'
import Icon from './Icon'

// กระดาษเขียนเนื้อเพลงด้วยปากกา (SPEC 4.1) รองรับแรงกดของ Apple Pencil
// - ปากกา/เมาส์ = เขียนเสมอ
// - นิ้ว = เลื่อนหน้า (กันฝ่ามือไปโดนแล้วเป็นเส้น) เว้นแต่เปิด "เขียนด้วยนิ้ว" (ไว้ใช้บนมือถือที่ไม่มีปากกา)
// - ยางลบ = ลบทั้งเส้นที่ลากผ่าน หรือสลับเป็น "บางส่วน" = ลบเฉพาะช่วงที่ยางลบผ่าน (กล่องข้อความลบทั้งกล่องเสมอ)
// - "พิมพ์" = แตะตรงไหนก็ได้แล้วพิมพ์ข้อความลงหน้าเดียวกัน (SPEC ฟีเจอร์ทีหลัง: ผสมพิมพ์กับเขียน)
//   แตะข้อความเดิม = แก้ / กดแล้วลากข้อความเดิม = ย้าย / ระหว่างพิมพ์มีที่จับไว้ลากกล่องด้วย
// - เลิกทำ/ทำซ้ำ: จำ "หน้าตาก่อนแก้" ทั้งหน้าไว้ (อาร์เรย์ใช้ของเดิมร่วมกัน ไม่ได้ก๊อปเส้นจริง เลยไม่เปลืองเมมโมรี)
// เซฟเองหลังหยุดเขียน 1 วินาที และตอนออกจากหน้า (value/onChange เป็นเอกสารลายมือ ดู lib/handwriting.js)

const SAVE_DELAY = 1000
const ERASER_RADIUS = 14
const DRAG_START = 6 // ขยับเกินกี่พิกเซลถึงนับว่าลาก (น้อยกว่านี้ = แตะเพื่อแก้)
const ZOOMS = [1, 1.5, 2]
const ZOOM_KEY = 'handwritingZoom'
const ERASER_KEY = 'eraserMode'

function loadEraserMode() {
  try {
    return localStorage.getItem(ERASER_KEY) === 'part' ? 'part' : 'whole'
  } catch {
    return 'whole'
  }
}

function loadZoom() {
  try {
    const value = Number(localStorage.getItem(ZOOM_KEY))
    return ZOOMS.includes(value) ? value : 1
  } catch {
    return 1
  }
}

// savedHistory / onHistory (ไม่ส่งก็ได้): เก็บประวัติเลิกทำไว้ข้างนอกตอนตัวเขียนถูกถอด (เช่น สลับหน้า)
// แล้วกลับมาเลิกทำต่อได้ — ใช้คืนเฉพาะถ้าหน้ายังเป็นของเดิมเป๊ะ (ไม่ได้ถูกซิงก์ทับระหว่างไม่อยู่)
export default function HandwritingCanvas({ value, onChange, savedHistory, onHistory, onEdit }) {
  const wrapRef = useRef(null)
  const canvasRef = useRef(null)
  const [restored] = useState(() => {
    const doc = normalizeDoc(value)
    return savedHistory && savedHistory.strokes === doc.strokes && savedHistory.texts === doc.texts ? savedHistory : null
  })
  // เอกสาร + ประวัติ undo/redo เก็บใน ref (เปลี่ยนทุกครั้งที่ลากปากกา ไม่ต้องให้ React วาดใหม่)
  const docRef = useRef(normalizeDoc(value))
  const undoRef = useRef(restored?.undo ?? []) // หน้าตาก่อนแก้แต่ละครั้ง { strokes, texts }
  const redoRef = useRef(restored?.redo ?? [])
  const activeRef = useRef(null) // { pointerId, stroke } ระหว่างเขียน / { pointerId, before, erasedAny } ระหว่างลบ / { pointerId, text, ... } ระหว่างจับข้อความ
  const penSeenRef = useRef(false)
  const dirtyRef = useRef(false)
  const saveTimerRef = useRef(null)
  const scaleRef = useRef(1)
  const sizeRef = useRef({ width: 0, height: 0 })
  const editingRef = useRef(null)

  const [tool, setTool] = useState('pen')
  const paper = useTheme() // 'light' | 'dark' สีกระดาษตามธีม
  // ช่องสี 4 ช่อง + ช่องที่ใช้อยู่ + สีไฮไลต์ (แต่ละช่องเปลี่ยนสีเองได้ จำไว้ในเครื่อง)
  const [pens, setPensState] = useState(loadPens)
  const setPens = (next) => {
    setPensState(next)
    savePens(next)
  }
  const color = pens.slots[pens.slot]
  // แผ่นเลือกสีที่เปิดอยู่: { highlight, textId } (textId = เปิดตอนกำลังแก้ข้อความนั้น เลือกแล้วเปลี่ยนสีข้อความด้วย)
  const [picking, setPicking] = useState(null)
  const [size, setSize] = useState('thin')
  const [fingerDraw, setFingerDraw] = useState(false)
  const [eraserMode, setEraserMode] = useState(loadEraserMode)
  // ซูม (จำไว้ในเครื่องนี้): กระดาษกว้างขึ้น เลื่อนซ้ายขวาได้ เขียนตัวเล็กๆ ได้ละเอียดขึ้น
  const [zoom, setZoom] = useState(loadZoom)
  // ข้อความที่กำลังพิมพ์/แก้ { id, x, y, s, c, v, original }
  const [editing, setEditing] = useState(null)
  // เปลี่ยนเลขนี้ = ให้วาดใหม่ทั้งหน้า / ปุ่ม undo/redo กดได้ไหม (เก็บเป็น state ปุ่มจะได้อัปเดตตาม)
  const [version, setVersion] = useState(0)
  const [history, setHistory] = useState(() => ({ canUndo: Boolean(restored?.undo.length), canRedo: Boolean(restored?.redo.length) }))
  const [penSeen, setPenSeen] = useState(false)
  // onEdit (ไม่ส่งก็ได้): บอกข้างนอกทุกครั้งที่หน้าเปลี่ยน ก่อนเซฟจริง (เซฟรอ 1 วิ)
  // เช่น ตัวเลือกหน้ารู้ทันทีว่าหน้านี้ว่างแล้ว ไม่ต้องถามยืนยันตอนลบ
  const onEditRef = useRef(onEdit)
  useEffect(() => {
    onEditRef.current = onEdit
  })
  // เปิดหน้ามา = บอกหน้าตาตั้งต้นด้วย (ของที่จำไว้จากรอบก่อนอาจเก่า ถ้ามีซิงก์มาระหว่างนั้น)
  useEffect(() => {
    onEditRef.current?.({ strokes: docRef.current.strokes, texts: docRef.current.texts })
  }, [])
  const bump = () => {
    setVersion((v) => v + 1)
    setHistory({ canUndo: undoRef.current.length > 0, canRedo: redoRef.current.length > 0 })
    onEditRef.current?.({ strokes: docRef.current.strokes, texts: docRef.current.texts })
  }
  editingRef.current = editing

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

  const snapshot = () => ({ strokes: docRef.current.strokes, texts: docRef.current.texts })

  // แก้เอกสาร 1 ครั้ง: จำหน้าตาก่อนแก้ไว้ให้เลิกทำได้ แล้วเซฟ
  function commit(changes, before = snapshot()) {
    undoRef.current.push(before)
    redoRef.current = []
    docRef.current = { ...docRef.current, ...changes }
    scheduleSave()
    bump()
  }

  // ลายมือเปลี่ยนจากข้างนอก (ซิงก์จากอีกเครื่อง) และเราไม่ได้กำลังเขียน/พิมพ์ค้างอยู่ → ใช้ของใหม่
  useEffect(() => {
    const incoming = normalizeDoc(value)
    if (incoming.rev && incoming.rev === docRef.current.rev) return
    if (dirtyRef.current || activeRef.current || editingRef.current) return
    // เนื้อหาเดิมเป๊ะ (เช่น ย้ายลำดับหน้า/เพิ่มหน้าอื่น เล่มได้ rev ใหม่) → จำ rev ใหม่ไว้ ไม่ล้างประวัติเลิกทำ
    if (incoming.strokes === docRef.current.strokes && incoming.texts === docRef.current.texts) {
      docRef.current = { ...docRef.current, rev: incoming.rev }
      return
    }
    docRef.current = incoming
    undoRef.current = []
    redoRef.current = []
    bump()
  }, [value])

  // ออกจากหน้า/สลับแท็บระหว่างพิมพ์ค้าง → เก็บข้อความที่พิมพ์ไว้ก่อน (ต้องอยู่ก่อน effect เซฟข้างล่าง
  // React เก็บกวาด effect ตามลำดับที่ประกาศ ข้อความจะเข้าเอกสารก่อน แล้ว effect ถัดไปค่อยเซฟ)
  // (เรียกผ่าน ref เพราะ effect เหล่านี้ผูกครั้งเดียว แต่ finishText เป็นฟังก์ชันใหม่ทุกครั้งที่วาด)
  const finishTextRef = useRef(null)
  useEffect(() => {
    finishTextRef.current = finishText
  })
  useEffect(
    () => () => {
      if (editingRef.current) finishTextRef.current?.()
    },
    [],
  )

  // ออกจากหน้า / สลับแอป → เซฟทันที ไม่รอ 1 วินาที
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState !== 'hidden') return
      if (editingRef.current) finishTextRef.current?.()
      save()
    }
    // ก่อนทำรูป/คัดลอกข้อความ (flushHandwriting) → เก็บข้อความที่พิมพ์ค้าง + เซฟทันที
    const onFlush = () => {
      if (editingRef.current) finishTextRef.current?.()
      save()
    }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', save)
    window.addEventListener(FLUSH_EVENT, onFlush)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', save)
      window.removeEventListener(FLUSH_EVENT, onFlush)
      save()
    }
  }, [save])

  // ถูกถอด → ส่งประวัติเลิกทำออกไปเก็บ (อยู่หลัง effect เซฟ: ข้อความที่พิมพ์ค้างเข้าเอกสารแล้ว)
  const onHistoryRef = useRef(onHistory)
  useEffect(() => {
    onHistoryRef.current = onHistory
  })
  useEffect(
    () => () =>
      onHistoryRef.current?.({
        undo: undoRef.current,
        redo: redoRef.current,
        strokes: docRef.current.strokes,
        texts: docRef.current.texts,
      }),
    [],
  )

  // วาดทุกอย่างใหม่บนกระดาษขนาดเดิม (เร็ว ไม่จองหน่วยความจำ canvas ใหม่)
  // extra = เส้นที่กำลังลากอยู่ (ไฮไลต์ต้องวาดใหม่ทั้งหน้าทุกครั้งที่ขยับ ไม่งั้นรอยต่อจะเข้ม)
  const paint = useCallback((extra) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const { width, height } = sizeRef.current
    const ctx = canvas.getContext('2d')
    const { strokes, texts } = docRef.current
    drawPaper(ctx, width, height, scaleRef.current, paper)
    drawStrokes(ctx, extra ? [...strokes, extra] : strokes, scaleRef.current, { texts, skipTextId: editingRef.current?.id, paper })
  }, [paper])

  // ปรับขนาดกระดาษตามจอ แล้ววาดใหม่: ตอนเปิด, ตอนจอเปลี่ยนขนาด/ซูม, ตอน undo/redo/ลบ
  const redraw = useCallback(() => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    if (!canvas || !wrap) return
    const cssWidth = wrap.clientWidth
    const scale = cssWidth / PAGE_WIDTH
    scaleRef.current = scale
    const cssHeight = pageHeight(docRef.current.strokes, docRef.current.texts) * scale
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

  // วาดใหม่เมื่อเนื้อหาเปลี่ยน, เมื่อเปลี่ยนซูม, เมื่อเริ่ม/เลิกพิมพ์ (ข้อความที่แก้อยู่ซ่อนจาก canvas)
  // (ไม่รอ ResizeObserver ซึ่งบางเครื่องยิงช้า/ไม่ยิงตอนกระดาษหด)
  useLayoutEffect(() => {
    redraw()
  }, [version, zoom, editing?.id, redraw])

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
      // กำลังพิมพ์ในช่องข้อความอยู่ = ไม่แย่ง (เช่นแก้ชื่อเพลง หรือพิมพ์ข้อความบนหน้า)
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
      // จับข้อความอยู่ = นิ้วลากข้อความ ไม่ใช่เลื่อนหน้า (pointerdown มาก่อน touchstart เสมอ)
      if (stylus || fingerDraw || activeRef.current?.text) event.preventDefault()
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
    // โหมดพิมพ์: แตะด้วยนิ้วได้เสมอ (แค่วางตำแหน่ง ไม่ได้ลากเส้น)
    if (event.pointerType === 'touch') return fingerDraw || tool === 'text'
    return event.button === 0 // เมาส์ปุ่มซ้าย
  }

  // ยางลบ: เอาเส้น/กล่องข้อความที่โดนออก (หน้าตาก่อนลบจดไว้ตอนเริ่มลาก ลากยาวแค่ไหนเลิกทำทีเดียวกลับมาหมด)
  function eraseAt(x, y) {
    const { strokes, texts } = docRef.current
    let strokesChanged = false
    let keptStrokes
    if (eraserMode === 'part') {
      keptStrokes = strokes.flatMap((stroke) => {
        const pieces = eraseStrokePart(stroke, x, y, ERASER_RADIUS)
        if (pieces === null) return [stroke]
        strokesChanged = true
        return pieces
      })
    } else {
      keptStrokes = strokes.filter((stroke) => !strokeHit(stroke, x, y, ERASER_RADIUS))
      strokesChanged = keptStrokes.length !== strokes.length
    }
    const keptTexts = texts.filter((text) => !textHit(text, x, y, 4))
    if (!strokesChanged && keptTexts.length === texts.length) return
    docRef.current = { ...docRef.current, strokes: keptStrokes, texts: keptTexts }
    activeRef.current.erasedAny = true
    bump()
  }

  // ---------------------------------------------------------------------------
  // พิมพ์ข้อความ
  // ---------------------------------------------------------------------------

  const textAt = (x, y) => [...docRef.current.texts].reverse().find((text) => textHit(text, x, y))

  function startText(x, y) {
    // ข้อความใหม่นั่งบนเส้นบรรทัดใต้จุดที่แตะ
    const s = TEXT_SIZE
    setEditing({ id: crypto.randomUUID(), x, y: snapTextTop(y, s), s, c: color, v: '', original: null })
  }

  function finishText(cancel = false) {
    const current = editingRef.current
    if (!current) return
    setEditing(null)
    if (cancel) return
    const { original, ...text } = current
    const value = text.v.replace(/\s+$/, '')
    const others = docRef.current.texts.filter((t) => t.id !== text.id)
    if (!value) {
      // ลบข้อความทั้งหมดออก = ลบกล่องนั้น
      if (original) commit({ texts: others })
      return
    }
    if (original && original.v === value && original.c === text.c && original.x === text.x && original.y === text.y) return
    commit({ texts: [...others, { ...text, v: value }] })
  }

  // ---------------------------------------------------------------------------
  // ปากกา / ไฮไลต์ / ยางลบ
  // ---------------------------------------------------------------------------

  function onPointerDown(event) {
    if (activeRef.current || !allowed(event)) return
    // กระดาษยังไม่มีขนาด (เช่นหน้ายังไม่โชว์) → ยังเขียนไม่ได้ ไม่งั้นพิกัดจะเป็นค่าเสีย
    if (!(scaleRef.current > 0)) redraw()
    if (!(scaleRef.current > 0)) return
    event.preventDefault()
    const { x, y, pressure } = toPage(event)
    if (tool === 'text') {
      // กำลังพิมพ์อยู่แล้วแตะที่อื่น = จบกล่องเดิม แล้วเริ่มกล่องใหม่ตรงที่แตะ
      if (editingRef.current) finishText()
      const hit = textAt(x, y)
      if (!hit) {
        startText(x, y)
        return
      }
      // โดนข้อความเดิม: ยังไม่รู้ว่าจะแตะแก้หรือลากย้าย รอดูว่าขยับไหม
      try {
        canvasRef.current.setPointerCapture(event.pointerId)
      } catch {
        // ไม่เป็นไร
      }
      activeRef.current = { pointerId: event.pointerId, text: hit, start: { x, y }, moved: false, snapshot: snapshot() }
      return
    }
    if (editingRef.current) finishText()
    // จับ pointer ไว้ ลากเลยขอบกระดาษก็ยังเป็นเส้นเดียวกัน (บางกรณีจับไม่ได้ ก็เขียนต่อได้ปกติ)
    try {
      canvasRef.current.setPointerCapture(event.pointerId)
    } catch {
      // ไม่เป็นไร
    }
    if (tool === 'eraser') {
      activeRef.current = { pointerId: event.pointerId, before: snapshot(), erasedAny: false, last: { x, y } }
      eraseAt(x, y)
      return
    }
    const stroke =
      tool === 'highlighter' ? { c: pens.highlighter, w: HIGHLIGHTER.w, h: 1, p: [] } : { c: color, w: PEN_SIZES[size], p: [] }
    addPoint(stroke, x, y, pressure)
    activeRef.current = { pointerId: event.pointerId, stroke }
    if (stroke.h) paint(stroke)
    else drawStroke(canvasRef.current.getContext('2d'), stroke, scaleRef.current, { paper })
  }

  function onPointerMove(event) {
    const active = activeRef.current
    if (!active && tool === 'text' && event.pointerType === 'mouse') {
      const { x, y } = toPage(event)
      canvasRef.current.style.cursor = textAt(x, y) ? 'grab' : 'text'
    }
    if (!active || active.pointerId !== event.pointerId) return
    event.preventDefault()
    if (active.text) {
      const { x, y } = toPage(event)
      const dx = x - active.start.x
      const dy = y - active.start.y
      if (!active.moved && Math.hypot(dx, dy) * scaleRef.current < DRAG_START) return
      active.moved = true
      const moved = moveText(active.text, active.text.x + dx, active.text.y + dy)
      docRef.current = { ...docRef.current, texts: active.snapshot.texts.map((text) => (text.id === moved.id ? moved : text)) }
      paint()
      return
    }
    // เบราว์เซอร์รวบหลายจุดเป็น event เดียวตอนเครื่องช้า ขอจุดที่ถูกรวบมาด้วย เส้นจะไม่หยัก
    const events = event.getCoalescedEvents?.() ?? [event]
    if (active.before) {
      for (const e of events) {
        const { x, y } = toPage(e)
        // ลากเร็วๆ ตำแหน่งยางลบกระโดดไกล → ลบทุกจุดระหว่างทางด้วย ไม่ให้เส้นที่อยู่ตรงกลางรอด
        const { last } = active
        const steps = Math.ceil(Math.hypot(x - last.x, y - last.y) / (ERASER_RADIUS / 2))
        for (let k = 1; k <= steps; k++) eraseAt(last.x + ((x - last.x) * k) / steps, last.y + ((y - last.y) * k) / steps)
        active.last = { x, y }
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
    else drawStroke(ctx, active.stroke, scaleRef.current, { from: Math.max(1, before - 1), paper })
  }

  function onPointerUp(event) {
    const active = activeRef.current
    if (!active || active.pointerId !== event.pointerId) return
    activeRef.current = null
    if (active.text) {
      if (!active.moved) {
        // แตะเฉยๆ = แก้ข้อความ (ถ้าระบบตัดการแตะไปเอง ไม่ต้องเปิด)
        if (event.type !== 'pointercancel') setEditing({ ...active.text, original: active.text })
        return
      }
      const moved = docRef.current.texts.find((text) => text.id === active.text.id)
      if (moved.x === active.text.x && moved.y === active.text.y) {
        docRef.current = { ...docRef.current, texts: active.snapshot.texts }
        return
      }
      commit({}, active.snapshot)
      return
    }
    if (active.before) {
      // ลบไปแล้ว (เอกสารเปลี่ยนตั้งแต่ตอนลาก) → จดหน้าตาก่อนลบไว้ให้เลิกทำได้
      if (active.erasedAny) {
        undoRef.current.push(active.before)
        redoRef.current = []
        scheduleSave()
        bump()
      }
      return
    }
    // หน้ายาวขึ้นเองถ้าเขียนใกล้ขอบล่าง (commit → bump → redraw)
    commit({ strokes: [...docRef.current.strokes, active.stroke] })
  }

  // ที่จับข้างกล่องที่กำลังพิมพ์: ลากย้ายได้โดยไม่ต้องจบการพิมพ์ก่อน (คีย์บอร์ดบนจอไม่หุบ)
  const gripRef = useRef(null)
  function startGrip(event) {
    event.preventDefault()
    const current = editingRef.current
    if (!current || !(scaleRef.current > 0)) return
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // ไม่เป็นไร
    }
    gripRef.current = { pointerId: event.pointerId, clientX: event.clientX, clientY: event.clientY, x: current.x, y: current.y }
  }
  function moveGrip(event) {
    const grip = gripRef.current
    if (!grip || grip.pointerId !== event.pointerId || !editingRef.current) return
    const dx = (event.clientX - grip.clientX) / scaleRef.current
    const dy = (event.clientY - grip.clientY) / scaleRef.current
    setEditing(moveText(editingRef.current, grip.x + dx, grip.y + dy))
  }
  function endGrip() {
    gripRef.current = null
  }

  function undo() {
    if (editingRef.current) finishText(true)
    const previous = undoRef.current.pop()
    if (!previous) return
    redoRef.current.push(snapshot())
    docRef.current = { ...docRef.current, ...previous }
    scheduleSave()
    bump()
  }

  function redo() {
    const next = redoRef.current.pop()
    if (!next) return
    undoRef.current.push(snapshot())
    docRef.current = { ...docRef.current, ...next }
    scheduleSave()
    bump()
  }

  async function clearAll() {
    const { strokes, texts } = docRef.current
    if (strokes.length === 0 && texts.length === 0) return
    if (!(await askConfirm({ title: 'ล้างทั้งหน้า?', detail: 'ลายมือและข้อความหน้านี้หายหมด กดเลิกทำเอากลับมาได้', action: 'ล้างหน้า' }))) return
    commit({ strokes: [], texts: [] })
  }

  // แตะช่องสี: กำลังพิมพ์อยู่ = เปลี่ยนสีข้อความนั้นด้วย / แตะช่องที่ใช้อยู่ซ้ำ = เปิดแผ่นเปลี่ยนสีของช่อง
  function chooseSlot(i) {
    const c = pens.slots[i]
    if (editingRef.current) {
      setEditing({ ...editingRef.current, c })
    } else if (tool !== 'text' && tool !== 'pen') {
      setTool('pen')
    } else if (i === pens.slot) {
      openPicker()
      return
    }
    setPens({ ...pens, slot: i })
  }

  function openPicker() {
    const current = editingRef.current
    if (current) finishText()
    setPicking({ highlight: tool === 'highlighter', textId: current?.id })
    if (tool === 'eraser') setTool('pen')
  }

  function pickColor(c) {
    const { highlight, textId } = picking
    setPicking(null)
    if (highlight) {
      setPens({ ...pens, highlighter: c })
      return
    }
    setPens({ ...pens, slots: pens.slots.map((old, i) => (i === pens.slot ? c : old)) })
    const { texts } = docRef.current
    if (texts.some((text) => text.id === textId && text.c !== c)) commit({ texts: texts.map((text) => (text.id === textId ? { ...text, c } : text)) })
  }

  const toolButton = (active) =>
    `flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-[10px] px-2 text-sm transition-colors disabled:opacity-30 ${active ? 'bg-select font-medium text-on-select' : 'text-neutral-300 active:bg-neutral-800'}`
  const selectTool = (next) => {
    if (editingRef.current) finishText()
    canvasRef.current.style.cursor = ''
    setTool(tool === next ? 'pen' : next)
  }
  const scale = scaleRef.current

  return (
    <div className="flex flex-col">
      {/* แถบเครื่องมือ ติดอยู่ด้านบนตอนเลื่อนหน้า: ซ้าย = เขียนด้วยอะไร, ขวา = ทำอะไรกับหน้า */}
      <div className="sticky top-0 z-[5] flex flex-wrap items-center gap-x-3 bg-neutral-950 pb-2">
        <div className="flex items-center" role="group" aria-label="สีปากกา">
          {pens.slots.map((c, i) => {
            const selected = editing ? editing.c === c : (tool === 'pen' || tool === 'text') && pens.slot === i
            return (
              <button
                key={i}
                // ไม่ให้โฟกัสหลุดจากช่องพิมพ์ (หลุด = จบการพิมพ์ สีจะไม่เปลี่ยน)
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => chooseSlot(i)}
                aria-label={`ปากกาช่อง ${i + 1}${c === INK ? ' (สีหมึกปกติ)' : ` สี ${c}`}`}
                aria-pressed={selected}
                className="flex h-9 w-8 items-center justify-center sm:w-9"
              >
                <span
                  className={`size-6 rounded-full transition-shadow ${selected ? 'ring-2 ring-neutral-100 ring-offset-2 ring-offset-neutral-950' : ''}`}
                  style={{ backgroundColor: inkOn(c, paper) }}
                />
              </button>
            )
          })}
          <button
            onMouseDown={(event) => event.preventDefault()}
            onClick={openPicker}
            aria-label={tool === 'highlighter' ? 'เลือกสีไฮไลต์เอง' : 'เลือกสีปากกาเอง'}
            title="เลือกสีเอง"
            className="flex h-9 w-8 items-center justify-center sm:w-9"
          >
            <span className="flex size-6 items-center justify-center rounded-full bg-[conic-gradient(#c2412d,#d9a21b,#7d8a55,#2a8c8c,#3f7fbf,#94529e,#c2412d)]">
              <span className="flex size-4 items-center justify-center rounded-full bg-neutral-950">
                <Icon name="plus" className="size-3" />
              </span>
            </span>
          </button>
        </div>

        <div className="flex items-center" role="group" aria-label="เครื่องมือเขียน">
          <button
            onClick={() => setSize(size === 'thin' ? 'thick' : 'thin')}
            className={toolButton(false)}
            aria-label={size === 'thin' ? 'ความหนาเส้น: บาง' : 'ความหนาเส้น: หนา'}
            title={size === 'thin' ? 'เส้นบาง' : 'เส้นหนา'}
          >
            <Icon name={size} className="size-6" />
          </button>
          <button onClick={() => selectTool('text')} className={toolButton(tool === 'text')} aria-pressed={tool === 'text'} aria-label="พิมพ์ข้อความ" title="พิมพ์ข้อความ">
            <Icon name="text" />
          </button>
          <button
            onClick={() => selectTool('highlighter')}
            className={toolButton(tool === 'highlighter')}
            aria-pressed={tool === 'highlighter'}
            aria-label="ไฮไลต์"
            title="ไฮไลต์"
          >
            <Icon name="highlighter" />
            <span aria-hidden="true" className="h-4 w-1.5 rounded-full" style={{ backgroundColor: pens.highlighter }} />
          </button>
          <button onClick={() => selectTool('eraser')} className={toolButton(tool === 'eraser')} aria-pressed={tool === 'eraser'} aria-label="ยางลบ" title="ยางลบ">
            <Icon name="eraser" />
          </button>
          {tool === 'eraser' && (
            <button
              onClick={() => {
                const next = eraserMode === 'part' ? 'whole' : 'part'
                setEraserMode(next)
                try {
                  localStorage.setItem(ERASER_KEY, next)
                } catch {
                  // จำไม่ได้ก็ไม่เป็นไร
                }
              }}
              className={`${toolButton(false)} underline decoration-neutral-600 underline-offset-4`}
              aria-label={`แบบยางลบ: ${eraserMode === 'part' ? 'ลบบางส่วน' : 'ลบทั้งเส้น'}`}
            >
              {eraserMode === 'part' ? 'บางส่วน' : 'ทั้งเส้น'}
            </button>
          )}
        </div>

        <div className="ml-auto flex items-center max-sm:ml-0 max-sm:w-full" role="group" aria-label="หน้ากระดาษ">
          <button onClick={undo} disabled={!history.canUndo} className={toolButton(false)} aria-label="เลิกทำ" title="เลิกทำ">
            <Icon name="undo" />
          </button>
          <button onClick={redo} disabled={!history.canRedo} className={toolButton(false)} aria-label="ทำซ้ำ" title="ทำซ้ำ">
            <Icon name="redo" />
          </button>
          <button onClick={() => setFingerDraw((v) => !v)} aria-pressed={fingerDraw} className={toolButton(fingerDraw)}>
            <Icon name="finger" />
            {fingerDraw ? 'นิ้วเขียน' : 'นิ้วเลื่อน'}
          </button>
          <button
            onClick={() => {
              // ช่องพิมพ์วางตามขนาดกระดาษ เปลี่ยนซูมกลางคันตำแหน่งจะเพี้ยน เลยจบการพิมพ์ก่อน
              if (editingRef.current) finishText()
              const next = ZOOMS[(ZOOMS.indexOf(zoom) + 1) % ZOOMS.length]
              setZoom(next)
              try {
                localStorage.setItem(ZOOM_KEY, String(next))
              } catch {
                // จำไม่ได้ก็ไม่เป็นไร
              }
            }}
            className={`${toolButton(zoom > 1)} tabular-nums`}
            aria-label={`ซูม ${Math.round(zoom * 100)}%`}
          >
            {Math.round(zoom * 100)}%
          </button>
          <button onClick={clearAll} className={`${toolButton(false)} max-sm:ml-auto`} aria-label="ล้างหน้า" title="ล้างหน้า">
            <Icon name="trash" />
          </button>
        </div>
      </div>

      {/* ซูม = กระดาษกว้างกว่าจอ เลื่อนซ้ายขวาด้วยนิ้วได้ */}
      <div className="w-full overflow-x-auto rounded-2xl bg-neutral-900 ring-1 ring-neutral-800 ring-inset">
        <div ref={wrapRef} className="relative" style={{ width: `${zoom * 100}%` }}>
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
          {editing && (
            <textarea
              autoFocus
              value={editing.v}
              onChange={(event) => setEditing({ ...editing, v: event.target.value })}
              onBlur={() => finishText()}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  event.preventDefault()
                  finishText(true)
                }
              }}
              rows={Math.max(1, editing.v.split('\n').length)}
              placeholder="พิมพ์ตรงนี้"
              aria-label="ข้อความบนหน้า"
              className="absolute resize-none overflow-hidden rounded bg-neutral-950/40 p-0 outline-none ring-1 ring-neutral-500"
              style={{
                left: editing.x * scale,
                top: editing.y * scale,
                fontSize: (editing.s ?? TEXT_SIZE) * scale,
                // ระยะบรรทัดเท่ากับตอนวาดลง canvas (บรรทัดละ LINE_GAP) ตอนพิมพ์กับตอนเสร็จจะได้ตรงกัน
                lineHeight: `${LINE_GAP * scale}px`,
                fontFamily: TEXT_FONT,
                color: inkOn(editing.c, paper),
                width: `min(${Math.max(6, ...editing.v.split('\n').map((line) => line.length + 2))}em, ${(PAGE_WIDTH - editing.x) * scale}px)`,
              }}
            />
          )}
          {editing && (
            <button
              onPointerDown={startGrip}
              onPointerMove={moveGrip}
              onPointerUp={endGrip}
              onPointerCancel={endGrip}
              // ไม่ให้โฟกัสหลุดจากช่องพิมพ์ (หลุด = จบการพิมพ์)
              onMouseDown={(event) => event.preventDefault()}
              tabIndex={-1}
              aria-label="ลากเพื่อย้ายข้อความ"
              title="ลากเพื่อย้ายข้อความ"
              className="absolute flex h-10 cursor-grab items-center gap-1 rounded-[10px] bg-select pr-3 pl-2 text-sm text-on-select select-none active:cursor-grabbing"
              style={{
                left: Math.min(editing.x * scale, PAGE_WIDTH * scale - 96),
                // ปกติอยู่เหนือกล่อง ถ้าติดขอบบนกระดาษย้ายไปอยู่ใต้กล่อง
                top: editing.y * scale >= 46 ? editing.y * scale - 46 : (editing.y + editing.v.split('\n').length * LINE_GAP) * scale + 10,
                touchAction: 'none',
              }}
            >
              <Icon name="grip" className="size-4" />
              ลากย้าย
            </button>
          )}
        </div>
      </div>
      {tool === 'text' && <p className="mt-3 text-sm text-neutral-400">แตะที่ว่าง = พิมพ์ใหม่ · แตะข้อความ = แก้ · กดข้อความแล้วลาก = ย้าย</p>}
      {picking && (
        <ColorSheet
          title={picking.highlight ? 'สีไฮไลต์' : `สีปากกาช่อง ${pens.slot + 1}`}
          value={picking.highlight ? pens.highlighter : color}
          paper={paper}
          highlight={picking.highlight}
          onPick={pickColor}
          onClose={() => setPicking(null)}
        />
      )}
      {!penSeen && tool !== 'text' && (
        <p className="mt-3 text-sm text-neutral-400">
          ปากกาไอแพดเขียนได้เลย ส่วนมือถือที่ไม่มีปากกา กด "นิ้วเลื่อน" ให้เป็น "นิ้วเขียน" ก่อน
        </p>
      )}
    </div>
  )
}
