import { movingAverage, percentile } from './dsp.js'
import { voicedMask } from './features.js'

// หา BPM ของเสียงฮัม (ไม่มีกลอง)
// 1. สร้าง "กราฟจุดเริ่มโน้ต" (onset envelope): ยิ่งสูง = ตรงนั้นน่าจะมีโน้ตใหม่เริ่ม
//    รวม 3 สัญญาณ: สเปกตรัมเปลี่ยน, ระดับเสียงขยับไปโน้ตใหม่, เสียงดังขึ้นฉับพลัน
// 2. หาว่ากราฟนี้ "ซ้ำตัวเอง" ทุกกี่วินาที (autocorrelation) → ช่วงที่ซ้ำ = 1 จังหวะ
// 3. คนส่วนใหญ่ร้องที่ราวๆ 80–160 BPM เลยถ่วงน้ำหนักให้ช่วงนี้นิดหน่อย กันตอบครึ่ง/สองเท่ามั่วๆ
// เหมือนฟังเสียงเท้าคนเดินผ่านกำแพง ไม่เห็นเท้า แต่จับจังหวะจากเสียงที่ซ้ำได้

const MIN_BPM = 50
const MAX_BPM = 220

function normalize(values) {
  const top = percentile(values, 0.99) || 1
  return values.map((v) => Math.min(v / top, 1.5))
}

// จุดที่เปลี่ยนไปร้องโน้ตใหม่ (หรือเริ่มร้องหลังเงียบ) โน้ตใหม่ต้องค้างอย่างน้อย 60ms ถึงนับ
function noteChangeOnsets(features) {
  const { midi } = features
  const mask = voicedMask(features, { minClarity: 0.8 })
  const out = new Float32Array(midi.length)
  const HOLD = 6
  let currentNote = null
  for (let f = 0; f < midi.length; f++) {
    if (!mask[f]) {
      // เงียบ/ไม่ชัด นานพอ = จบโน้ต
      let silent = 0
      while (f + silent < midi.length && !mask[f + silent] && silent < HOLD) silent++
      if (silent >= HOLD) currentNote = null
      continue
    }
    const note = Math.round(midi[f])
    if (note === currentNote) continue
    let held = 0
    while (f + held < midi.length && mask[f + held] && Math.abs(midi[f + held] - note) < 0.6) held++
    if (held >= HOLD) {
      out[f] = 1
      currentNote = note
    }
  }
  return out
}

function energyRise(level) {
  const out = new Float32Array(level.length)
  for (let f = 1; f < level.length; f++) {
    const rise = Math.log1p(level[f] * 1000) - Math.log1p(level[f - 1] * 1000)
    out[f] = rise > 0 ? rise : 0
  }
  return out
}

// กระจายแต่ละจุดให้กว้างขึ้นเล็กน้อย (คนร้องไม่ตรงเป๊ะทุกโน้ต)
function smear(values, radius = 2) {
  const out = new Float32Array(values.length)
  for (let i = 0; i < values.length; i++) {
    if (!values[i]) continue
    for (let d = -radius; d <= radius; d++) {
      const j = i + d
      if (j >= 0 && j < values.length) out[j] += values[i] * (1 - Math.abs(d) / (radius + 1))
    }
  }
  return out
}

export function onsetEnvelope(features) {
  const flux = normalize(features.flux)
  const notes = smear(noteChangeOnsets(features))
  const energy = normalize(energyRise(features.level))
  const combined = new Float32Array(flux.length)
  for (let i = 0; i < combined.length; i++) combined[i] = flux[i] + 1.2 * notes[i] + 0.5 * energy[i]
  // ลบเส้นฐาน (ช่วงที่ดังต่อเนื่อง) เหลือแต่ "ยอด" ที่เป็นจุดเริ่มโน้ต
  const baseline = movingAverage(combined, Math.round(features.fps * 0.4))
  for (let i = 0; i < combined.length; i++) combined[i] = Math.max(0, combined[i] - baseline[i])
  return combined
}

function autocorrelate(envelope, maxLag) {
  const n = envelope.length
  const out = new Float64Array(maxLag + 2)
  for (let lag = 0; lag <= maxLag + 1; lag++) {
    let sum = 0
    for (let i = 0; i + lag < n; i++) sum += envelope[i] * envelope[i + lag]
    // หารด้วยจำนวนคู่ที่เอามาคูณ ไม่งั้น lag ยาวจะเสียเปรียบเพราะคู่น้อยกว่า
    out[lag] = sum / (n - lag)
  }
  const zero = out[0] || 1
  for (let lag = 0; lag < out.length; lag++) out[lag] /= zero
  return out
}

// อ่านค่าระหว่างช่อง (lag เป็นทศนิยมได้)
function at(values, position) {
  const left = Math.floor(position)
  if (left + 1 >= values.length) return 0
  const t = position - left
  return values[left] * (1 - t) + values[left + 1] * t
}

// ค่าที่จูนไว้ (ดู tests/tune-tempo.mjs ว่าจูนยังไง) ห้องทดลองส่งค่าอื่นมาลองได้
export const DEFAULT_TEMPO_OPTIONS = {
  // จังหวะจริงไม่ได้ซ้ำแค่ทุก 1 จังหวะ แต่ซ้ำทุก 2, 4 จังหวะ (ห้อง) และมีโน้ตครึ่งจังหวะด้วย
  // [ทวีคูณของช่วง, น้ำหนัก] ช่วยแยกจังหวะจริงออกจากช่วงหลอก เช่นโน้ตประจุด (1.5 จังหวะ) ที่ทำให้ได้ 2/3 ของ BPM จริง
  weights: [
    [1, 1],
    [2, 0.5],
    [4, 0.3],
    [0.5, 0.7],
  ],
  // จุดกึ่งกลางที่ถ่วงไว้ และความกว้าง (หน่วยอ็อกเทฟของจังหวะ: 1 = ครึ่ง/สองเท่า)
  priorCenter: 120,
  priorWidth: 1.2,
  // 0 = ปิด, 0.8 = ถ้าที่ 1.5 เท่าซ้ำได้อย่างน้อย 80% ของคำตอบเดิม ให้เปลี่ยนไปใช้ตัวที่เร็วกว่า
  dottedCheck: 0.7,
}

export function detectTempo(features, options = {}) {
  const { weights, priorCenter, priorWidth, dottedCheck } = { ...DEFAULT_TEMPO_OPTIONS, ...options }
  const prior = (bpm) => Math.exp(-0.5 * (Math.log2(bpm / priorCenter) / priorWidth) ** 2)
  const { fps } = features
  if (features.durationSec < 4) return null
  const envelope = onsetEnvelope(features)
  const maxLag = Math.ceil((60 * fps) / MIN_BPM) * 4
  const ac = autocorrelate(envelope, maxLag)

  // ไล่ทุก BPM ทีละ 0.5 ให้คะแนน = ความซ้ำที่ช่วงนั้น × น้ำหนักช่วงที่คนร้องกันบ่อย
  const scored = []
  for (let bpm = MIN_BPM; bpm <= MAX_BPM; bpm += 0.5) {
    const lag = (60 * fps) / bpm
    const periodic = weights.reduce((sum, [multiple, weight]) => sum + weight * at(ac, lag * multiple), 0)
    scored.push({ bpm, raw: periodic, score: periodic * prior(bpm) })
  }

  // ยอดเขา (local maximum) เท่านั้นที่นับเป็นตัวเลือก
  const peaks = scored.filter((s, i) => i > 0 && i < scored.length - 1 && s.score >= scored[i - 1].score && s.score >= scored[i + 1].score)
  peaks.sort((a, b) => b.score - a.score)
  if (peaks.length === 0) return null
  let best = peaks[0]

  // กับดักที่เจอบ่อย: ทำนองมีโน้ตประจุด (ยาว 1.5 จังหวะ) เยอะ → ได้ 2/3 ของ BPM จริง
  // ถ้าที่ 1.5 เท่าของคำตอบก็ซ้ำได้ดีพอๆ กัน ให้เชื่อตัวที่เร็วกว่า
  if (dottedCheck) {
    const faster = peaks.find((p) => Math.abs(p.bpm - best.bpm * 1.5) <= 2)
    if (faster && faster.bpm <= MAX_BPM && faster.raw >= dottedCheck * best.raw) best = faster
  }

  // ตัวเลือกอื่นที่ไม่ซ้ำกับอันดับต้นๆ (ห่างกันเกิน 3 BPM)
  const candidates = []
  for (const peak of peaks) {
    if (candidates.every((c) => Math.abs(c.bpm - peak.bpm) > 3)) candidates.push(peak)
    if (candidates.length === 4) break
  }

  if (!candidates.includes(best)) candidates.unshift(best)
  const second = candidates.find((c) => c !== best)?.score ?? 0
  return {
    bpm: Math.round(best.bpm),
    confidence: Math.max(0, Math.min(1, (best.score - second) / (best.score || 1))),
    candidates: candidates.map((c) => Math.round(c.bpm)),
  }
}
