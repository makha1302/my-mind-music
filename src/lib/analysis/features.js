import FFT from 'fft.js'
import { PitchDetector } from 'pitchy'
import { frequencyToMidi } from '../music/notes.js'
import { hannWindow, resample, rms } from './dsp.js'

// แตกเสียงเป็น "เฟรม" สั้นๆ ทุก 10 มิลลิวินาที แล้ววัด 3 อย่างในแต่ละเฟรม
// 1. ความดัง (rms)
// 2. ระดับเสียง (pitch) ด้วยวิธี McLeod จากไลบรารี pitchy + ความมั่นใจ (clarity 0–1)
// 3. สเปกตรัม เอาไว้หาว่า "มีอะไรเปลี่ยน" ตรงไหน (spectral flux) ใช้หาจุดเริ่มโน้ตสำหรับ BPM
// ทั้ง Key และ BPM ใช้ข้อมูลชุดนี้ร่วมกัน คำนวณรอบเดียว

export const ANALYSIS_RATE = 16000
const FRAME = 1024 // 64ms ที่ 16kHz พอจับเสียงต่ำสุดของผู้ชาย (~70Hz) ได้หลายรอบคลื่น
const HOP = 160 // 10ms = 100 เฟรมต่อวินาที
export const FRAMES_PER_SECOND = ANALYSIS_RATE / HOP
// ใช้แค่ความถี่ไม่เกิน 4kHz หาจุดเปลี่ยน (เสียงร้องอยู่แถวนี้ เหนือขึ้นไปเป็นเสียงลม/ซ่า)
const FLUX_MAX_BIN = Math.floor((4000 / ANALYSIS_RATE) * FRAME)

export function extractFeatures(samples, sampleRate) {
  const audio = resample(samples, sampleRate, ANALYSIS_RATE)
  const frameCount = Math.max(0, Math.floor((audio.length - FRAME) / HOP) + 1)

  const level = new Float32Array(frameCount)
  const midi = new Float32Array(frameCount).fill(NaN)
  const clarity = new Float32Array(frameCount)
  const flux = new Float32Array(frameCount)

  const detector = PitchDetector.forFloat32Array(FRAME)
  // ให้ pitchy ตอบทุกเฟรมแม้เสียงเบา แล้วเรากรองเองทีหลังด้วย clarity + ความดัง
  // (clarityThreshold ของ pitchy ไม่ใช่เกณฑ์ทิ้งเฟรม แต่เป็นค่า K ของวิธี McLeod ใช้ค่าตั้งต้น 0.9 ตามงานวิจัย)
  detector.minVolumeAbsolute = 0

  const fft = new FFT(FRAME)
  const window = hannWindow(FRAME)
  const windowed = new Float32Array(FRAME)
  const spectrum = fft.createComplexArray()
  let previous = new Float32Array(FLUX_MAX_BIN)
  let current = new Float32Array(FLUX_MAX_BIN)

  for (let f = 0; f < frameCount; f++) {
    const start = f * HOP
    const frame = audio.subarray(start, start + FRAME)
    level[f] = rms(audio, start, FRAME)

    const [hz, howClear] = detector.findPitch(frame, ANALYSIS_RATE)
    clarity[f] = howClear
    if (hz >= 60 && hz <= 1100) midi[f] = frequencyToMidi(hz)

    for (let i = 0; i < FRAME; i++) windowed[i] = frame[i] * window[i]
    fft.realTransform(spectrum, windowed)
    let sum = 0
    for (let k = 1; k < FLUX_MAX_BIN; k++) {
      const re = spectrum[2 * k]
      const im = spectrum[2 * k + 1]
      // log ทำให้เสียงเบาๆ ก็มีผล ไม่ใช่แค่เสียงดังที่สุดชนะ
      current[k] = Math.log1p(100 * Math.sqrt(re * re + im * im))
      const rise = current[k] - previous[k]
      if (rise > 0) sum += rise
    }
    flux[f] = f === 0 ? 0 : sum
    ;[previous, current] = [current, previous]
  }

  return {
    fps: FRAMES_PER_SECOND,
    durationSec: audio.length / ANALYSIS_RATE,
    level,
    midi,
    clarity,
    flux,
  }
}

// เฟรมไหน "มีเสียงร้องชัดๆ" (ใช้ทั้งหาคีย์และหาจุดเปลี่ยนโน้ต)
// เกณฑ์ความดังเทียบกับช่วงที่ดังของคลิปเอง ไมค์ใกล้/ไกลก็ใช้ได้
export function voicedMask(features, { minClarity = 0.85 } = {}) {
  const { level, midi, clarity } = features
  const sorted = Float32Array.from(level).sort()
  const loud = sorted[Math.floor(sorted.length * 0.95)] || 0
  const gate = loud * 0.12
  const mask = new Uint8Array(level.length)
  for (let f = 0; f < level.length; f++) {
    mask[f] = level[f] > gate && clarity[f] >= minClarity && !Number.isNaN(midi[f]) ? 1 : 0
  }
  return mask
}
