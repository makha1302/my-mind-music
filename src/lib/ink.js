// สีหมึกบนกระดาษแต่ละแบบ
// ลายมือเก็บสีเดียว แต่กระดาษมีหลายสี (ขาวนวล / น้ำตาลเข้ม / ขาวไว้พิมพ์) สีที่ชัดบนพื้นมืดอาจมองไม่เห็นบนพื้นสว่าง
// เลยแปลงสีตอนวาดเท่านั้น ไม่แก้ของที่เก็บไว้ → สลับธีมไปมาได้ เปิดจากเครื่องที่ยังไม่อัปเดตก็ยังอ่านออก

export const INK = '#f5f5f5' // "สีหมึกปกติ" ของแอป (เก็บเป็นสีขาวมาตั้งแต่ตอนแอปพื้นมืดล้วน) = เข้มบนกระดาษสว่าง ครีมบนกระดาษมืด

// สีตั้งต้นเดิมที่สดเกินไปบนพื้นสว่าง → เฉดที่อ่านออก
const ON_LIGHT = { '#f87171': '#c2412d', '#38bdf8': '#2273a0', '#facc15': '#a9760a' }

// ต้องตรงกับ neutral-900 ใน src/index.css (กระดาษในแอปโปร่ง เห็นพื้นนั้น)
export const PAPERS = {
  light: { background: '#ffffff', lines: '#ebe4d9', gap: '#d9cab8', ink: '#2f2018', presets: { [INK]: '#2f2018', ...ON_LIGHT } },
  dark: { background: '#2a1f19', lines: '#43342a', gap: '#140e0b', ink: '#f3e4c9', presets: { [INK]: '#f3e4c9' } },
  white: { background: '#ffffff', lines: '#e5e5e5', gap: '#a3a3a3', ink: '#171717', presets: { [INK]: '#171717', ...ON_LIGHT } },
}

// "#ABC", "aabbcc" → "#aabbcc" / ไม่ใช่สี = null
export function normalizeHex(text) {
  const hex = String(text ?? '').trim().replace(/^#/, '').toLowerCase()
  if (/^[0-9a-f]{3}$/.test(hex)) return `#${[...hex].map((c) => c + c).join('')}`
  return /^[0-9a-f]{6}$/.test(hex) ? `#${hex}` : null
}

const toRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const toHex = (rgb) => `#${rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`

function luminance(hex) {
  const [r, g, b] = toRgb(hex).map((v) => {
    const s = v / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

// 1 = สีเดียวกัน (มองไม่เห็น) ... 21 = ดำบนขาว
export function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

// สีที่เลือกเองใช้ตามจริง ยกเว้นจางจนกลืนกับกระดาษ → ค่อยๆ ผสมหมึกเข้าไปจนพอมองเห็น
const MIN_CONTRAST = 1.7
const cache = new Map()

export function inkOn(color, paper) {
  const sheet = PAPERS[paper]
  if (!sheet) return color
  const id = `${paper}${color}`
  if (!cache.has(id)) cache.set(id, compute(color, sheet))
  return cache.get(id)
}

function compute(color, sheet) {
  if (sheet.presets[color]) return sheet.presets[color]
  const hex = normalizeHex(color)
  if (!hex) return color
  const [from, to] = [toRgb(hex), toRgb(sheet.ink)]
  for (let t = 0; t < 1; t += 0.05) {
    const mixed = toHex(from.map((v, i) => v + (to[i] - v) * t))
    if (contrast(mixed, sheet.background) >= MIN_CONTRAST) return mixed
  }
  return sheet.ink
}

// h 0–360, s/l 0–100
export function hexToHsl(hex) {
  const [r, g, b] = toRgb(hex).map((v) => v / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  const l = (max + min) / 2
  if (d === 0) return { h: 0, s: 0, l: l * 100 }
  const s = d / (1 - Math.abs(2 * l - 1))
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return { h: h * 60, s: s * 100, l: l * 100 }
}

export function hslToHex({ h, s, l }) {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100)
  const channel = (n) => {
    const k = (n + h / 30) % 12
    return (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255
  }
  return toHex([channel(0), channel(8), channel(4)])
}

// ---------------------------------------------------------------------------
// ช่องสีบนแถบเครื่องมือ: 4 ช่อง เปลี่ยนสีได้ทุกช่อง + สีไฮไลต์ (จำไว้ในเครื่องนี้)
// ---------------------------------------------------------------------------
const KEY = 'penColors'
export const DEFAULT_PENS = { slots: [INK, '#f87171', '#38bdf8', '#facc15'], slot: 0, highlighter: '#facc15' }

export function loadPens() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY))
    const slots = DEFAULT_PENS.slots.map((color, i) => normalizeHex(saved?.slots?.[i]) ?? color)
    return { slots, slot: slots[saved?.slot] ? saved.slot : 0, highlighter: normalizeHex(saved?.highlighter) ?? DEFAULT_PENS.highlighter }
  } catch {
    return DEFAULT_PENS
  }
}

export function savePens(pens) {
  try {
    localStorage.setItem(KEY, JSON.stringify(pens))
  } catch {
    // จำไม่ได้ก็ไม่เป็นไร ใช้ได้จนกว่าจะปิดหน้า
  }
}
