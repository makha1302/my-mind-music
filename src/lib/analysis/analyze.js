import { formatKey } from '../music/notes.js'
import { extractFeatures } from './features.js'
import { detectKey } from './key.js'
import { extractMelody } from './melody.js'
import { detectTempo } from './tempo.js'

// วิเคราะห์เสียง 1 คลิป: รับตัวเลขเสียงดิบ (Float32Array ช่องเดียว) คืน BPM + Key
// ไม่แตะ DOM / IndexedDB เลย → รันใน Web Worker ได้ และเทสใน Node ได้
// คลิปยาวมากตัดเหลือ 3 นาทีแรก (ฮัมไอเดียปกติไม่ถึง และไอแพดจะได้ไม่ช้า)
export const MAX_SECONDS = 180

// options (ห้องทดลองใช้ลองค่าอื่น แอปจริงใช้ค่าตั้งต้น):
//   keyProfile: 'aarden' | 'kk' | 'temperley', keyWeighting: 'log' | 'duration' | 'notes'
//   tempo: ดู DEFAULT_TEMPO_OPTIONS ใน tempo.js
export function analyzeSamples(samples, sampleRate, options = {}) {
  const started = Date.now()
  const features = extractFeatures(limitLength(samples, sampleRate), sampleRate)
  return { ...detectAll(features, options), elapsedMs: Date.now() - started }
}

// ห้องทดลอง: วิเคราะห์คลิปเดียวด้วยหลายการตั้งค่า แยกเสียงเป็นเฟรมครั้งเดียว (ส่วนที่ช้าที่สุด) แล้วใช้ซ้ำ
// variants = { ชื่อ: options } คืน { ชื่อ: ผล }
export function analyzeVariants(samples, sampleRate, variants) {
  const started = Date.now()
  const features = extractFeatures(limitLength(samples, sampleRate), sampleRate)
  const results = {}
  for (const [name, options] of Object.entries(variants)) results[name] = detectAll(features, options)
  return { results, elapsedMs: Date.now() - started }
}

function limitLength(samples, sampleRate) {
  return samples.length > MAX_SECONDS * sampleRate ? samples.subarray(0, MAX_SECONDS * sampleRate) : samples
}

function detectAll(features, { keyProfile, keyWeighting, tempo } = {}) {
  const key = detectKey(features, { profile: keyProfile, weighting: keyWeighting })
  const tempoResult = detectTempo(features, tempo)
  return {
    bpm: tempoResult?.bpm ?? null,
    bpmConfidence: tempoResult?.confidence ?? 0,
    bpmCandidates: tempoResult?.candidates ?? [],
    key: key ? formatKey(key.key) : null,
    keyConfidence: key?.confidence ?? 0,
    keyCandidates: key?.candidates.map((c) => formatKey(c.key)) ?? [],
    tuningCents: key?.tuningCents ?? 0,
    // ทำนองโดยประมาณ: [{ midi, start, duration }] (ปัดทศนิยมให้ส่งข้าม worker / เก็บได้เบาๆ)
    melody: extractMelody(features, { tuningCents: key?.tuningCents ?? 0 }).map((n) => ({
      midi: n.midi,
      start: Math.round(n.start * 100) / 100,
      duration: Math.round(n.duration * 100) / 100,
    })),
    durationSec: features.durationSec,
  }
}
