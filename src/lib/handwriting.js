// ลายมือเนื้อเพลง (SPEC 4.1) เก็บเป็น "เส้น" ไม่ใช่รูปภาพ → ไฟล์เล็ก ซิงก์ได้ ย่อขยายไม่แตก
//
// รูปแบบที่เก็บ (JSON ใน projects.handwriting):
// {
//   v: 1,
//   width: 1000,          ← ความกว้างกระดาษแบบสมมติ ทุกเครื่องใช้เลขเดียวกัน จอเล็กจอใหญ่แค่ย่อขยาย
//   rev: 'uuid',          ← เปลี่ยนทุกครั้งที่เซฟ ใช้ดูว่า "ลายมือชุดนี้ใช่ชุดที่เราเพิ่งเซฟเองไหม"
//   strokes: [{ c: '#f5f5f5', w: 3, p: [x, y, แรงกด, x, y, แรงกด, ...] }]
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

export function emptyDoc() {
  return { v: 1, width: PAGE_WIDTH, rev: null, strokes: [] }
}

export function normalizeDoc(doc) {
  if (!doc || doc.v !== 1 || !Array.isArray(doc.strokes)) return emptyDoc()
  // เส้นที่ไม่มีจุด หรือพิกัดเสีย ข้ามไป (ไม่ให้ทั้งหน้าวาดไม่ขึ้นเพราะเส้นเดียว)
  const valid = (stroke) => Array.isArray(stroke?.p) && stroke.p.length >= 3 && Number.isFinite(stroke.p[0]) && Number.isFinite(stroke.p[1])
  return doc.strokes.every(valid) ? doc : { ...doc, strokes: doc.strokes.filter(valid) }
}

const round1 = (n) => Math.round(n * 10) / 10
const round2 = (n) => Math.round(n * 100) / 100

export function addPoint(stroke, x, y, pressure) {
  // กันพิกัดเสีย (NaN/Infinity) หลุดเข้าไปในเอกสาร ถ้าหลุดไปแล้วเซฟเป็น JSON จะกลายเป็น null
  if (!Number.isFinite(x) || !Number.isFinite(y)) return
  stroke.p.push(round1(x), round1(y), round2(Number.isFinite(pressure) ? pressure : 0.5))
}

// ความสูงกระดาษ: พอสำหรับลายมือล่างสุด + ที่ว่างให้เขียนต่อ
export function pageHeight(strokes) {
  let bottom = 0
  for (const stroke of strokes) {
    for (let i = 1; i < stroke.p.length; i += 3) if (stroke.p[i] > bottom) bottom = stroke.p[i]
  }
  return Math.max(MIN_HEIGHT, Math.ceil((bottom + EXTRA_SPACE) / LINE_GAP) * LINE_GAP)
}

// เส้นไหนโดนยางลบ (มีจุดใดจุดหนึ่งอยู่ใกล้ตำแหน่งยางลบ)
export function strokeHit(stroke, x, y, radius) {
  const r2 = radius * radius
  for (let i = 0; i < stroke.p.length; i += 3) {
    const dx = stroke.p[i] - x
    const dy = stroke.p[i + 1] - y
    if (dx * dx + dy * dy <= r2) return true
  }
  return false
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

// วาดทุกเส้น: ไฮไลต์ก่อน (อยู่ชั้นล่าง) แล้วค่อยตัวหนังสือทับ
export function drawStrokes(ctx, strokes, scale) {
  for (const stroke of strokes) if (stroke.h) drawHighlight(ctx, stroke, scale)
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
export function drawPaper(ctx, widthPx, heightPx, scale) {
  ctx.clearRect(0, 0, widthPx, heightPx)
  ctx.strokeStyle = '#262626'
  ctx.lineWidth = 1
  for (let y = LINE_GAP; y * scale < heightPx; y += LINE_GAP) {
    ctx.beginPath()
    ctx.moveTo(0, Math.round(y * scale) + 0.5)
    ctx.lineTo(widthPx, Math.round(y * scale) + 0.5)
    ctx.stroke()
  }
}
