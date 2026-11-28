// ลายมือเนื้อเพลง (SPEC 4.1) เก็บเป็น "เส้น" ไม่ใช่รูปภาพ → ไฟล์เล็ก ซิงก์ได้ ย่อขยายไม่แตก
//
// รูปแบบที่เก็บ (JSON ใน projects.handwriting):
// {
//   v: 1,
//   width: 1000,          ← ความกว้างกระดาษแบบสมมติ ทุกเครื่องใช้เลขเดียวกัน จอเล็กจอใหญ่แค่ย่อขยาย
//   rev: 'uuid',          ← เปลี่ยนทุกครั้งที่เซฟ ใช้ดูว่า "ลายมือชุดนี้ใช่ชุดที่เราเพิ่งเซฟเองไหม"
//   strokes: [{ c: '#f5f5f5', w: 3, p: [x, y, แรงกด, x, y, แรงกด, ...] }]   (h: 1 = ไฮไลต์)
//   texts: [{ id, x, y, s: ขนาดตัวอักษร, c: สี, v: 'ข้อความ\nหลายบรรทัดได้' }]   ← ข้อความที่พิมพ์ (มุมซ้ายบนอยู่ที่ x, y)
// }
// เก็บจุดเป็นอาร์เรย์แบนๆ ทศนิยม 1 ตำแหน่ง จะได้ไม่บวม (ลายมือหนึ่งหน้าประมาณหลักร้อย KB)

export const PAGE_WIDTH = 1000
export const LINE_GAP = 72 // ระยะห่างเส้นบรรทัด (หน่วยเดียวกับ PAGE_WIDTH)
export const MIN_HEIGHT = 1400
const EXTRA_SPACE = 600 // เผื่อที่ว่างใต้ลายมือล่างสุด ให้เขียนต่อได้เลย

export const PEN_COLORS = ['#f5f5f5', '#f87171', '#38bdf8', '#facc15']
export const PEN_SIZES = { thin: 2.4, thick: 4.5 }
// ปากกาเน้นข้อความ: เส้นกว้าง สีโปร่ง วาดอยู่ใต้ตัวหนังสือ (h: 1 ในเอกสาร)
export const HIGHLIGHTER = { c: '#facc15', w: 22, alpha: 0.32 }

// ข้อความที่พิมพ์: ขนาดตั้งต้น (หน่วยเดียวกับ PAGE_WIDTH)
// แต่ละบรรทัดห่างกันเท่าเส้นบรรทัดของกระดาษ (LINE_GAP) ตัวหนังสือจะนั่งบนเส้นพอดีเหมือนเขียนในสมุด
export const TEXT_SIZE = 40

// มุมบนของข้อความ ให้ตัวหนังสือบรรทัดแรกนั่งบนเส้นบรรทัดที่อยู่ใต้จุดที่แตะ
export function snapTextTop(y, size = TEXT_SIZE) {
  const line = Math.max(1, Math.ceil(y / LINE_GAP))
  return line * LINE_GAP - size - 10
}
export const TEXT_FONT = '"Noto Sans Thai", "Sukhumvit Set", "Thonburi", system-ui, sans-serif'

export function emptyDoc() {
  return { v: 1, width: PAGE_WIDTH, rev: null, strokes: [], texts: [] }
}

export function normalizeDoc(doc) {
  if (!doc || doc.v !== 1 || !Array.isArray(doc.strokes)) return emptyDoc()
  // เส้น/ข้อความที่พิกัดเสีย ข้ามไป (ไม่ให้ทั้งหน้าวาดไม่ขึ้นเพราะอันเดียว)
  const validStroke = (stroke) => Array.isArray(stroke?.p) && stroke.p.length >= 3 && Number.isFinite(stroke.p[0]) && Number.isFinite(stroke.p[1])
  const validText = (text) => typeof text?.v === 'string' && text.v !== '' && Number.isFinite(text.x) && Number.isFinite(text.y)
  const texts = Array.isArray(doc.texts) ? doc.texts : []
  if (doc.strokes.every(validStroke) && texts.every(validText) && Array.isArray(doc.texts)) return doc
  return { ...doc, strokes: doc.strokes.filter(validStroke), texts: texts.filter(validText) }
}

// กรอบของข้อความ (กะประมาณจากจำนวนตัวอักษร ไม่ต้องใช้ canvas วัด) ใช้ตอนแตะเลือก/ยางลบ/คิดความสูงหน้า
export function textBox(text) {
  const lines = text.v.split('\n')
  const size = text.s ?? TEXT_SIZE
  const longest = Math.max(...lines.map((line) => line.length), 1)
  return { x: text.x, y: text.y, width: longest * size * 0.62, height: (lines.length - 1) * LINE_GAP + size * 1.3 }
}

export function textHit(text, x, y, padding = 8) {
  const box = textBox(text)
  return x >= box.x - padding && x <= box.x + box.width + padding && y >= box.y - padding && y <= box.y + box.height + padding
}

const round1 = (n) => Math.round(n * 10) / 10
const round2 = (n) => Math.round(n * 100) / 100

export function addPoint(stroke, x, y, pressure) {
  // กันพิกัดเสีย (NaN/Infinity) หลุดเข้าไปในเอกสาร ถ้าหลุดไปแล้วเซฟเป็น JSON จะกลายเป็น null
  if (!Number.isFinite(x) || !Number.isFinite(y)) return
  stroke.p.push(round1(x), round1(y), round2(Number.isFinite(pressure) ? pressure : 0.5))
}

// ความสูงกระดาษ: พอสำหรับลายมือ/ข้อความล่างสุด + ที่ว่างให้เขียนต่อ
export function pageHeight(strokes, texts = []) {
  return Math.max(MIN_HEIGHT, Math.ceil((contentBottom(strokes, texts) + EXTRA_SPACE) / LINE_GAP) * LINE_GAP)
}

// จุดล่างสุดที่มีลายมือ/ข้อความ (0 = หน้าว่าง)
export function contentBottom(strokes, texts = []) {
  let bottom = 0
  for (const stroke of strokes) {
    for (let i = 1; i < stroke.p.length; i += 3) if (stroke.p[i] > bottom) bottom = stroke.p[i]
  }
  for (const text of texts) {
    const box = textBox(text)
    if (box.y + box.height > bottom) bottom = box.y + box.height
  }
  return bottom
}

// ระยะจากจุด (x, y) ถึงท่อนเส้นตรง a→b (ยกกำลังสอง)
function segmentDistance2(ax, ay, bx, by, x, y) {
  const dx = bx - ax
  const dy = by - ay
  const length2 = dx * dx + dy * dy
  const t = length2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / length2))
  const px = ax + t * dx - x
  const py = ay + t * dy - y
  return px * px + py * py
}

// เส้นไหนโดนยางลบ: ดูทั้งจุดและเส้นที่ลากระหว่างจุด (เขียนเร็วๆ จุดห่างกัน ยางลบผ่านตรงกลางก็ต้องโดน)
export function strokeHit(stroke, x, y, radius) {
  const r2 = radius * radius
  const p = stroke.p
  if (p.length === 3) return (p[0] - x) ** 2 + (p[1] - y) ** 2 <= r2
  for (let i = 3; i < p.length; i += 3) {
    if (segmentDistance2(p[i - 3], p[i - 2], p[i], p[i + 1], x, y) <= r2) return true
  }
  return false
}

// ยางลบแบบลบบางส่วน: ตัดเฉพาะช่วงที่อยู่ในวงยางลบออก เส้นที่เหลือแยกเป็นหลายเส้นได้
// วิธี: เติมจุดถี่ๆ ในท่อนที่ยาวกว่าครึ่งรัศมีก่อน (ไม่งั้นท่อนยาวที่ผ่านวงยางลบจะไม่ถูกตัด)
// แล้วเก็บเฉพาะช่วงจุดที่อยู่นอกวง ช่วงที่เหลือจุดเดียวทิ้งไป (กลายเป็นจุดเล็กๆ ดูเหมือนเศษ)
// คืน null = ไม่โดนเลย (ใช้เส้นเดิม), [] = ลบหมด, [เส้น, เส้น] = เหลือเป็นท่อนๆ
export function eraseStrokePart(stroke, x, y, radius) {
  if (!strokeHit(stroke, x, y, radius)) return null
  const p = stroke.p
  if (p.length === 3) return []
  const r2 = radius * radius
  const step = radius / 2
  const round = (v) => Math.round(v * 10) / 10
  const pieces = []
  let current = []
  const visit = (px, py, pressure) => {
    if ((px - x) ** 2 + (py - y) ** 2 <= r2) {
      if (current.length >= 6) pieces.push(current)
      current = []
    } else {
      current.push(round(px), round(py), pressure)
    }
  }
  visit(p[0], p[1], p[2])
  for (let i = 3; i < p.length; i += 3) {
    const [ax, ay, ap, bx, by, bp] = [p[i - 3], p[i - 2], p[i - 1], p[i], p[i + 1], p[i + 2]]
    const length = Math.hypot(bx - ax, by - ay)
    // เติมจุดเฉพาะท่อนที่อยู่ใกล้ยางลบ (ท่อนอื่นเก็บจุดเดิม ไม่ให้เอกสารบวม)
    const near = segmentDistance2(ax, ay, bx, by, x, y) <= (radius + step) ** 2
    const extra = near && length > step ? Math.ceil(length / step) - 1 : 0
    for (let k = 1; k <= extra; k++) {
      const t = k / (extra + 1)
      visit(ax + (bx - ax) * t, ay + (by - ay) * t, round(ap + (bp - ap) * t))
    }
    visit(bx, by, bp)
  }
  if (current.length >= 6) pieces.push(current)
  return pieces.map((points) => ({ ...stroke, p: points }))
}

// ความหนาเส้นตามแรงกด: กดเบาบาง กดแรงหนา (นิ้ว/เมาส์ไม่มีแรงกด ได้ 0.5 ตลอด)
const widthAt = (stroke, pressure) => stroke.w * (0.35 + 0.9 * pressure)

// ไฮไลต์วาดเป็นเส้นเดียวทั้งเส้น ความกว้างคงที่ (ถ้าวาดทีละท่อนแบบปากกา ตรงรอยต่อจะซ้อนกันจนเข้มเป็นจุดๆ)
function drawHighlight(ctx, stroke, scale) {
  const p = stroke.p
  ctx.save()
  ctx.globalAlpha = HIGHLIGHTER.alpha
  ctx.strokeStyle = stroke.c
  ctx.lineWidth = stroke.w * scale
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(p[0] * scale, p[1] * scale)
  // จุดเดียว = ลากไปที่เดิม ให้ lineCap วาดเป็นวงกลม
  if (p.length === 3) ctx.lineTo(p[0] * scale + 0.01, p[1] * scale)
  for (let i = 3; i < p.length; i += 3) ctx.lineTo(p[i] * scale, p[i + 1] * scale)
  ctx.stroke()
  ctx.restore()
}

// วาดข้อความที่พิมพ์ (หลายบรรทัดได้)
export function drawText(ctx, text, scale) {
  const size = (text.s ?? TEXT_SIZE) * scale
  ctx.save()
  ctx.fillStyle = text.c
  ctx.font = `${size}px ${TEXT_FONT}`
  ctx.textBaseline = 'top'
  text.v.split('\n').forEach((line, i) => ctx.fillText(line, text.x * scale, (text.y + i * LINE_GAP) * scale))
  ctx.restore()
}

// วาดทุกอย่างเป็นชั้น: ไฮไลต์ (ล่างสุด) → ข้อความที่พิมพ์ → ลายมือ (บนสุด เขียนเสริมทับข้อความได้)
// skipTextId = ข้อความที่กำลังแก้อยู่ (โชว์ในช่องพิมพ์แทน ไม่วาดซ้อน)
export function drawStrokes(ctx, strokes, scale, texts = [], skipTextId = null) {
  for (const stroke of strokes) if (stroke.h) drawHighlight(ctx, stroke, scale)
  for (const text of texts) if (text.id !== skipTextId) drawText(ctx, text, scale)
  for (const stroke of strokes) if (!stroke.h) drawStroke(ctx, stroke, scale)
}

// วาดเส้นเดียว ตั้งแต่จุดที่ from (ใช้วาดต่อทีละนิดระหว่างเขียน ไม่ต้องวาดใหม่ทั้งเส้น)
export function drawStroke(ctx, stroke, scale, from = 0) {
  if (stroke.h) {
    drawHighlight(ctx, stroke, scale)
    return
  }
  const p = stroke.p
  const count = p.length / 3
  ctx.strokeStyle = stroke.c
  ctx.fillStyle = stroke.c
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (count === 1) {
    ctx.beginPath()
    ctx.arc(p[0] * scale, p[1] * scale, (widthAt(stroke, p[2]) * scale) / 2, 0, Math.PI * 2)
    ctx.fill()
    return
  }
  // ต่อจุดด้วยเส้นโค้ง (ผ่านจุดกึ่งกลางระหว่างจุด) ลายมือจะลื่น ไม่เป็นเหลี่ยม
  for (let i = Math.max(1, from); i < count; i++) {
    const x0 = p[(i - 1) * 3]
    const y0 = p[(i - 1) * 3 + 1]
    const x1 = p[i * 3]
    const y1 = p[i * 3 + 1]
    const prevMidX = i >= 2 ? (p[(i - 2) * 3] + x0) / 2 : x0
    const prevMidY = i >= 2 ? (p[(i - 2) * 3 + 1] + y0) / 2 : y0
    const midX = (x0 + x1) / 2
    const midY = (y0 + y1) / 2
    ctx.lineWidth = widthAt(stroke, (p[(i - 1) * 3 + 2] + p[i * 3 + 2]) / 2) * scale
    ctx.beginPath()
    ctx.moveTo(prevMidX * scale, prevMidY * scale)
    ctx.quadraticCurveTo(x0 * scale, y0 * scale, midX * scale, midY * scale)
    // ช่วงสุดท้ายของเส้น ลากไปถึงปลายจริง
    if (i === count - 1) ctx.lineTo(x1 * scale, y1 * scale)
    ctx.stroke()
  }
}

// เส้นบรรทัดจางๆ เหมือนสมุด ช่วยให้เขียนเนื้อเพลงตรง
export function drawPaper(ctx, widthPx, heightPx, scale, { background = null, lines = '#262626' } = {}) {
  ctx.clearRect(0, 0, widthPx, heightPx)
  if (background) {
    ctx.fillStyle = background
    ctx.fillRect(0, 0, widthPx, heightPx)
  }
  ctx.strokeStyle = lines
  ctx.lineWidth = 1
  for (let y = LINE_GAP; y * scale < heightPx; y += LINE_GAP) {
    ctx.beginPath()
    ctx.moveTo(0, Math.round(y * scale) + 0.5)
    ctx.lineTo(widthPx, Math.round(y * scale) + 0.5)
    ctx.stroke()
  }
}

// ---------------------------------------------------------------------------
// บันทึกหน้าเป็นรูป (ส่งเนื้อเพลงให้เพื่อน / เก็บไว้ในอัลบั้ม)
// light = พื้นขาวไว้พิมพ์ออกกระดาษ: ปากกาสีขาวกลายเป็นสีดำ สีอื่นคงเดิม
// ตัดความสูงพอดีเนื้อหา (ไม่เอาที่ว่างเผื่อเขียนต่อท้ายหน้า)
// ---------------------------------------------------------------------------

const LIGHT_SWAP = { '#f5f5f5': '#171717', '#facc15': '#ca8a04' }

export function pageImage(doc, { light = false, width = 1600 } = {}) {
  const page = normalizeDoc(doc)
  const swap = (color) => (light ? (LIGHT_SWAP[color] ?? color) : color)
  // ไฮไลต์บนพื้นขาวใช้สีเดิม (โปร่งอยู่แล้ว) ที่เหลือเปลี่ยนตาม LIGHT_SWAP
  const strokes = page.strokes.map((stroke) => (stroke.h ? stroke : { ...stroke, c: swap(stroke.c) }))
  const texts = page.texts.map((text) => ({ ...text, c: swap(text.c) }))
  const scale = width / PAGE_WIDTH
  const heightUnits = Math.max(contentBottom(page.strokes, page.texts) + LINE_GAP, LINE_GAP * 4)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = Math.round(heightUnits * scale)
  const ctx = canvas.getContext('2d')
  drawPaper(ctx, canvas.width, canvas.height, scale, light ? { background: '#ffffff', lines: '#e5e5e5' } : { background: '#171717' })
  drawStrokes(ctx, strokes, scale, texts)
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('สร้างรูปไม่สำเร็จ'))), 'image/png'))
}
