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
//   more: [{ id, strokes, texts }]   ← หน้า 2, 3, ... (ไม่มี = มีหน้าเดียว)
// หน้า 1 อยู่ที่ strokes/texts เหมือนเดิม หน้าถัดไปอยู่ใน more → แอปเวอร์ชันเก่าที่ยังไม่อัปเดตเปิดได้
// (เห็นแค่หน้า 1) และตอนเซฟก็ยังเก็บ more ไว้ครบ เพราะมันก๊อปทั้งเอกสารแล้วแก้แค่ strokes/texts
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

// ย้ายข้อความไปที่ (x, y) = มุมซ้ายบนใหม่: ซ้ายขวาอิสระ แต่ไม่หลุดกระดาษ, บนล่างเกาะเส้นบรรทัดที่ใกล้ที่สุด
export function moveText(text, x, y) {
  const size = text.s ?? TEXT_SIZE
  const line = Math.max(1, Math.round((y + size + 10) / LINE_GAP))
  return { ...text, x: Math.round(Math.max(0, Math.min(PAGE_WIDTH - size * 2, x))), y: line * LINE_GAP - size - 10 }
}
export const TEXT_FONT = '"Noto Sans Thai", "Sukhumvit Set", "Thonburi", system-ui, sans-serif'

export function emptyDoc() {
  return { v: 1, width: PAGE_WIDTH, rev: null, strokes: [], texts: [] }
}

// เส้น/ข้อความที่พิกัดเสีย ข้ามไป (ไม่ให้ทั้งหน้าวาดไม่ขึ้นเพราะอันเดียว)
const validStroke = (stroke) => Array.isArray(stroke?.p) && stroke.p.length >= 3 && Number.isFinite(stroke.p[0]) && Number.isFinite(stroke.p[1])
const validText = (text) => typeof text?.v === 'string' && text.v !== '' && Number.isFinite(text.x) && Number.isFinite(text.y)

function cleanPage(page) {
  const strokes = Array.isArray(page?.strokes) ? page.strokes : []
  const texts = Array.isArray(page?.texts) ? page.texts : []
  if (strokes.every(validStroke) && texts.every(validText) && Array.isArray(page.strokes) && Array.isArray(page.texts)) return page
  return { ...page, strokes: strokes.filter(validStroke), texts: texts.filter(validText) }
}

export function normalizeDoc(doc) {
  if (!doc || doc.v !== 1 || !Array.isArray(doc.strokes)) return emptyDoc()
  const first = cleanPage(doc)
  if (doc.more === undefined) return first
  const more = Array.isArray(doc.more) ? doc.more.filter((page) => page && typeof page === 'object').map(cleanPage) : []
  const sameMore = Array.isArray(doc.more) && more.length === doc.more.length && more.every((page, i) => page === doc.more[i])
  return first === doc && sameMore ? doc : { ...first, more }
}

// ---------------------------------------------------------------------------
// หลายหน้า: แต่ละหน้าเป็น { strokes, texts } หน้าที่แก้อยู่ส่งให้ HandwritingCanvas เป็นเอกสารหน้าเดียว
// ---------------------------------------------------------------------------

// ทุกหน้าเรียงกัน [{ id, strokes, texts }] (id ของหน้า 1 เก็บที่ pageId ของเล่ม เอกสารเก่าไม่มี = 'first')
export const FIRST_PAGE = 'first'
export function docPages(doc) {
  const full = normalizeDoc(doc)
  return [{ id: full.pageId ?? FIRST_PAGE, strokes: full.strokes, texts: full.texts }, ...(full.more ?? [])]
}

// ใส่หน้ากลับเข้าเล่มตาม id (หน้าถูกลบไปแล้ว = คืน null ไม่ต้องเซฟ)
export function withPageId(doc, id, page) {
  const index = docPages(doc).findIndex((p) => p.id === id)
  return index < 0 ? null : withPage(doc, index, page)
}

export function pageCount(doc) {
  return docPages(doc).length
}

// เอกสารหน้าเดียวของหน้าที่ index (rev เดียวกับทั้งเล่ม ให้ตัวเขียนรู้ว่าเป็นของที่ตัวเองเพิ่งเซฟ)
export function pageDoc(doc, index) {
  const full = normalizeDoc(doc)
  const page = docPages(full)[index] ?? { strokes: [], texts: [] }
  return { v: 1, width: PAGE_WIDTH, rev: full.rev, strokes: page.strokes, texts: page.texts }
}

// ใส่หน้าที่แก้แล้วกลับเข้าเล่ม (rev ตามหน้าที่เพิ่งเซฟ)
export function withPage(doc, index, page) {
  const full = normalizeDoc(doc)
  const content = { strokes: page.strokes, texts: page.texts }
  const rev = page.rev ?? full.rev
  if (index === 0) return { ...full, ...content, rev }
  const more = [...(full.more ?? [])]
  while (more.length < index) more.push({ id: crypto.randomUUID(), strokes: [], texts: [] })
  more[index - 1] = { ...more[index - 1], ...content }
  return { ...full, more, rev }
}

export function addPage(doc) {
  const full = normalizeDoc(doc)
  return { ...full, more: [...(full.more ?? []), { id: crypto.randomUUID(), strokes: [], texts: [] }], rev: crypto.randomUUID() }
}

// ประกอบเล่มใหม่จากรายการหน้า (หน้าแรกไป strokes/texts + pageId, ที่เหลือไป more) id ของทุกหน้าคงเดิม
// ตัวเขียนที่ค้างเซฟอยู่จะได้หาหน้าตัวเองเจอแม้หน้าเลื่อนลำดับไปแล้ว
function fromPages(full, pages) {
  const rest = { ...full }
  delete rest.more
  delete rest.pageId
  const [first, ...others] = pages
  return {
    ...rest,
    ...(first.id !== FIRST_PAGE ? { pageId: first.id } : {}),
    strokes: first.strokes,
    texts: first.texts,
    ...(others.length ? { more: others } : {}),
    rev: crypto.randomUUID(),
  }
}

// ลบหน้า (เหลือหน้าเดียวแล้วลบไม่ได้ ใช้ "ล้างหน้า" แทน) ลบหน้า 1 = หน้า 2 ขึ้นมาเป็นหน้า 1
export function removePage(doc, index) {
  const full = normalizeDoc(doc)
  const pages = docPages(full)
  if (pages.length <= 1 || index < 0 || index >= pages.length) return full
  return fromPages(full, pages.filter((_, i) => i !== index))
}

// ย้ายหน้าจากลำดับ from ไป to (เช่น เอาท่อนฮุคขึ้นไปไว้หน้าแรก)
export function movePage(doc, from, to) {
  const full = normalizeDoc(doc)
  const pages = docPages(full)
  if (from === to || from < 0 || to < 0 || from >= pages.length || to >= pages.length) return full
  const moved = [...pages]
  const [page] = moved.splice(from, 1)
  moved.splice(to, 0, page)
  return fromPages(full, moved)
}

export function isPageEmpty(page) {
  return page.strokes.length === 0 && page.texts.length === 0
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
export function drawPaper(ctx, widthPx, heightPx, scale, { background = null, lines = '#2a383b' } = {}) {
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

// หน้าที่จะอยู่ในรูป + ความสูง (หน่วยกระดาษ) หน้าว่างข้ามไป ถ้าว่างทุกหน้าเอาหน้า 1 มาเป็นรูปเปล่าๆ
export function imagePages(doc) {
  const pages = docPages(doc)
  const used = pages.filter((page) => !isPageEmpty(page))
  return (used.length ? used : pages.slice(0, 1)).map((page) => ({
    page,
    height: Math.max(contentBottom(page.strokes, page.texts) + LINE_GAP, LINE_GAP * 4),
  }))
}

// ตัวเขียนเซฟหลังหยุดเขียน 1 วิ: ก่อนทำรูป/คัดลอกข้อความ สั่งให้เซฟเส้นที่ค้างอยู่ทันที (ไม่งั้นเส้นล่าสุดหลุด)
export const FLUSH_EVENT = 'handwriting-flush'
export function flushHandwriting() {
  window.dispatchEvent(new Event(FLUSH_EVENT))
}

const PAGE_GAP = 48 // ช่องคั่นระหว่างหน้าในรูป (หน่วยกระดาษ)

// หลายหน้า = ต่อกันลงไปในรูปเดียว คั่นด้วยแถบสีเข้มกว่า (ส่งให้เพื่อนทีเดียวจบ)
export function pageImage(doc, { light = false, width = 1600 } = {}) {
  const swap = (color) => (light ? (LIGHT_SWAP[color] ?? color) : color)
  const scale = width / PAGE_WIDTH
  const pages = imagePages(doc)
  const totalUnits = pages.reduce((sum, { height }) => sum + height, 0) + PAGE_GAP * (pages.length - 1)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = Math.round(totalUnits * scale)
  const ctx = canvas.getContext('2d')
  const paper = light ? { background: '#ffffff', lines: '#e5e5e5' } : { background: '#1a2427' }
  ctx.fillStyle = light ? '#a3a3a3' : '#000000'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  let top = 0
  for (const { page, height } of pages) {
    // ไฮไลต์บนพื้นขาวใช้สีเดิม (โปร่งอยู่แล้ว) ที่เหลือเปลี่ยนตาม LIGHT_SWAP
    const strokes = page.strokes.map((stroke) => (stroke.h ? stroke : { ...stroke, c: swap(stroke.c) }))
    const texts = page.texts.map((text) => ({ ...text, c: swap(text.c) }))
    const heightPx = Math.round(height * scale)
    ctx.save()
    ctx.translate(0, Math.round(top * scale))
    ctx.beginPath()
    ctx.rect(0, 0, canvas.width, heightPx)
    ctx.clip()
    drawPaper(ctx, canvas.width, heightPx, scale, paper)
    drawStrokes(ctx, strokes, scale, texts)
    ctx.restore()
    top += height + PAGE_GAP
  }
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('สร้างรูปไม่สำเร็จ'))), 'image/png'))
}
