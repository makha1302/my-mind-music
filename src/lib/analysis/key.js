import { mod12 } from '../music/notes.js'
import { pearson } from './dsp.js'
import { voicedMask } from './features.js'

// หาคีย์ของเสียงฮัม
// 1. เก็บเฉพาะเฟรมที่ร้องเป็นโน้ตนิ่งๆ (ตัดช่วงไถเสียงระหว่างโน้ตออก)
// 2. ชดเชยกรณีร้องเพี้ยนทั้งเพลง (เช่นทุกโน้ตต่ำไป 30 cent) ด้วยค่าเฉลี่ยความเพี้ยน
// 3. นับเวลาที่แต่ละตัวโน้ต (C, C#, ..., B) ถูกร้อง → ได้ "ฮิสโตแกรม" 12 ช่อง
// 4. เทียบกับรูปแบบมาตรฐานของ 24 คีย์ (key profile) ทุกตัว คีย์ไหนหน้าตาคล้ายที่สุด = คำตอบ
// เหมือนดูว่าในตะกร้ามีผลไม้อะไรบ้างกี่ลูก แล้วเดาว่ามาจากสวนไหน

// รูปแบบคีย์จากงานวิจัย (ค่ายิ่งสูง = โน้ตนั้นสำคัญในคีย์นั้น) ตำแหน่ง 0 = โน้ตหลักของคีย์
export const KEY_PROFILES = {
  // Krumhansl & Kessler (1982) จากการทดลองฟังของคน ใช้กันแพร่หลายที่สุด
  kk: {
    major: [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88],
    minor: [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17],
  },
  // Temperley (2001) จากโน้ตเพลงคลาสสิก เน้นโน้ตในสเกลชัดกว่า
  temperley: {
    major: [5, 2, 3.5, 2, 4.5, 4, 2, 4.5, 2, 3.5, 1.5, 4],
    minor: [5, 2, 3.5, 4.5, 2, 4, 2, 4.5, 3.5, 2, 1.5, 4],
  },
  // Aarden (2003) นับจากทำนองเพลงพื้นบ้านจริง (ทำนองล้วน ใกล้กับเสียงฮัมที่สุด)
  aarden: {
    major: [17.77, 0.15, 14.93, 0.16, 19.8, 11.36, 0.29, 22.06, 0.15, 8.15, 0.23, 4.95],
    minor: [18.26, 0.74, 14.05, 16.86, 0.7, 14.44, 0.7, 18.62, 4.57, 1.93, 7.38, 1.76],
  },
}

// ไถเสียงเปลี่ยนเกินเท่านี้ (หน่วย semitone) ต่อเฟรม = กำลังเลื่อนระหว่างโน้ต ไม่นับ
const MAX_STEP = 0.35

// วิธีนับน้ำหนักของแต่ละโน้ตในฮิสโตแกรม (เทียบกันใน tests/tune-key.mjs)
// duration = ร้องนานเท่าไหร่ก็นับเท่านั้น, notes = โน้ตละ 1 ไม่สนความยาว, log = กลางๆ (โน้ตยาวได้เปรียบนิดหน่อย)
const RUN_WEIGHTS = {
  duration: (frames) => frames,
  notes: () => 10,
  log: (frames) => 10 * Math.log2(1 + frames / 10),
}

export function pitchClassHistogram(features, { weighting = 'log' } = {}) {
  const { midi, clarity } = features
  const mask = voicedMask(features)

  // เลือกเฟรมที่นิ่ง: เพื่อนบ้านทั้งสองข้างระดับเสียงใกล้กัน
  const steady = []
  for (let f = 1; f < midi.length - 1; f++) {
    if (!mask[f] || !mask[f - 1] || !mask[f + 1]) continue
    if (Math.abs(midi[f] - midi[f - 1]) > MAX_STEP || Math.abs(midi[f + 1] - midi[f]) > MAX_STEP) continue
    steady.push(f)
  }

  // ความเพี้ยนเฉลี่ย: ใช้ค่าเฉลี่ยแบบวงกลม เพราะ +0.49 กับ -0.49 semitone จริงๆ อยู่ใกล้กัน
  let x = 0
  let y = 0
  for (const f of steady) {
    const angle = 2 * Math.PI * (midi[f] - Math.round(midi[f]))
    x += Math.cos(angle) * clarity[f]
    y += Math.sin(angle) * clarity[f]
  }
  const tuning = steady.length ? Math.atan2(y, x) / (2 * Math.PI) : 0

  // รวมเฟรมที่ติดกันและเป็นโน้ตเดียวกันเป็น "โน้ต 1 ตัว" แล้วให้น้ำหนักตามวิธีที่เลือก
  const histogram = new Array(12).fill(0)
  const weigh = RUN_WEIGHTS[weighting]
  let runPitch = -1
  let runFrames = 0
  let runClarity = 0
  let lastFrame = -2
  const flush = () => {
    if (runFrames >= 3) histogram[runPitch] += weigh(runFrames) * (runClarity / runFrames)
    runFrames = 0
    runClarity = 0
  }
  for (const f of steady) {
    const pitch = mod12(Math.round(midi[f] - tuning))
    if (pitch !== runPitch || f !== lastFrame + 1) {
      flush()
      runPitch = pitch
    }
    runFrames++
    runClarity += clarity[f]
    lastFrame = f
  }
  flush()
  return { histogram, tuningCents: Math.round(tuning * 100), steadyFrames: steady.length }
}

export function rankKeys(histogram, profileName = 'aarden') {
  const profile = KEY_PROFILES[profileName]
  const results = []
  for (let tonic = 0; tonic < 12; tonic++) {
    // หมุนฮิสโตแกรมให้ตัวโน้ต tonic อยู่ตำแหน่ง 0 แล้วเทียบกับรูปแบบ
    const rotated = histogram.map((_, i) => histogram[mod12(i + tonic)])
    for (const mode of ['major', 'minor']) {
      results.push({ tonic, mode, score: pearson(rotated, profile[mode]) })
    }
  }
  return results.sort((a, b) => b.score - a.score)
}

// คืน null ถ้าเสียงร้องชัดๆ น้อยเกินไป (เช่นอัดแต่เสียงลม หรือสั้นเกิน)
export function detectKey(features, { profile = 'aarden', weighting = 'log' } = {}) {
  const { histogram, tuningCents, steadyFrames } = pitchClassHistogram(features, { weighting })
  const steadySeconds = steadyFrames / features.fps
  if (steadySeconds < 1) return null
  const ranked = rankKeys(histogram, profile)
  const [best, second] = ranked
  return {
    key: { tonic: best.tonic, mode: best.mode },
    // ห่างจากอันดับ 2 แค่ไหน (ยิ่งมากยิ่งมั่นใจ)
    confidence: Math.max(0, Math.min(1, (best.score - second.score) * 5)),
    candidates: ranked.slice(0, 5).map(({ tonic, mode, score }) => ({ key: { tonic, mode }, score })),
    histogram,
    tuningCents,
    steadySeconds,
  }
}
