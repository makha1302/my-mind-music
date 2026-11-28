import { midiToFrequency } from './notes.js'

// เสียงเปียโนจำลอง (SPEC ฟีเจอร์ทีหลัง: ดู/ฟังคอร์ดแบบเปียโน) ไม่ต้องมีไฟล์เสียง
// หลักการ: เสียงเปียโน 1 โน้ต = คลื่นไซน์หลายลูกซ้อนกัน (ความถี่ 1×, 2×, 3×, ...)
// - ลูกสูงๆ เบากว่าและหายเร็วกว่า → ตอนกดเสียงสดใส แล้วค่อยๆ ทุ้มนุ่มลง
// - สายเปียโนแข็ง ลูกสูงเลยเพี้ยนสูงขึ้นนิดๆ (inharmonicity) ทำให้ไม่เหมือนออร์แกน
// - โน้ตต่ำดังนานกว่าโน้ตสูง เหมือนสายยาวสั่นนานกว่า
// สร้างครั้งเดียวต่อโน้ตแล้วเก็บไว้ (ราว 10ms ต่อโน้ต)

const SECONDS = 2.6
const PARTIALS = 9
const INHARMONICITY = 0.00035
const ATTACK = 0.004
const ROLL_GAP = 0.012 // กดคอร์ดเหลื่อมกันนิดเดียว ให้ฟังเป็นธรรมชาติ ไม่แข็งเหมือนเครื่อง

const cache = new Map()

export function pianoSamples(sampleRate, midi) {
  const frequency = midiToFrequency(midi)
  const length = Math.floor(sampleRate * SECONDS)
  const out = new Float32Array(length)
  // โน้ตต่ำ (ความถี่ต่ำ) ค้างนานกว่า
  const baseDecay = 1.6 * Math.sqrt(261.6 / frequency) + 0.5
  for (let n = 1; n <= PARTIALS; n++) {
    const partial = n * frequency * Math.sqrt(1 + INHARMONICITY * n * n)
    if (partial > sampleRate / 2.2) break
    const amplitude = 1 / n ** 1.4
    const decay = baseDecay / n ** 0.8
    const step = (2 * Math.PI * partial) / sampleRate
    const phase = Math.random() * Math.PI * 2
    for (let i = 0; i < length; i++) {
      const t = i / sampleRate
      out[i] += amplitude * Math.exp(-t / decay) * Math.sin(phase + step * i)
    }
  }
  // ค่อยๆ ดังขึ้นช่วงสั้นๆ ตอนค้อนตีสาย (ไม่งั้นมีเสียงคลิก) และค่อยๆ เงียบตอนท้าย
  const attack = Math.floor(ATTACK * sampleRate)
  const tail = Math.floor(0.25 * sampleRate)
  let peak = 0
  for (let i = 0; i < length; i++) {
    if (i < attack) out[i] *= i / attack
    if (i > length - tail) out[i] *= (length - i) / tail
    peak = Math.max(peak, Math.abs(out[i]))
  }
  if (peak > 0) for (let i = 0; i < length; i++) out[i] /= peak
  return out
}

function pianoBuffer(ctx, midi) {
  const key = `${ctx.sampleRate}:${midi}`
  if (!cache.has(key)) {
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * SECONDS), ctx.sampleRate)
    buffer.getChannelData(0).set(pianoSamples(ctx.sampleRate, midi))
    cache.set(key, buffer)
  }
  return cache.get(key)
}

// เล่นโน้ตหลายตัวพร้อมกัน (คอร์ด) หรือตัวเดียว
export function playPianoNotes(ctx, midis, { gain = 0.5 } = {}) {
  if (midis.length === 0) return
  const master = ctx.createGain()
  master.gain.value = gain / Math.sqrt(midis.length)
  master.connect(ctx.destination)
  const start = ctx.currentTime + 0.02
  ;[...midis]
    .sort((a, b) => a - b)
    .forEach((midi, i) => {
      const source = ctx.createBufferSource()
      source.buffer = pianoBuffer(ctx, midi)
      source.connect(master)
      source.start(start + i * ROLL_GAP)
    })
}
