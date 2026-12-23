import { useEffect, useState } from 'react'
import { mixToMono } from './analysis/dsp.js'
import { db } from './db.js'
import { isRecordingNow, onRecordingChange } from './recordingState.js'

// คลื่นเสียงของคลิป: ย่อไฟล์เสียงทั้งไฟล์เหลือแท่งความดัง 72 แท่ง (0–100) ไว้วาดในรายการ
// ทำครั้งเดียวต่อคลิปแล้วเก็บในตาราง peaks (เฉพาะเครื่องนี้ ไม่ซิงก์ ไม่อยู่ในไฟล์สำรอง ทำใหม่จากไฟล์เสียงได้เสมอ)
export const PEAK_COUNT = 72

// ไฟล์ใหญ่กว่านี้ (นำเข้าเพลงยาวๆ) ถอดทั้งไฟล์แล้วกินหน่วยความจำมาก ไม่ทำคลื่นให้ โชว์เส้นเรียบแทน
const MAX_BYTES = 8 * 1024 * 1024
const DECODE_RATE = 22050 // Safari รุ่นเก่ารับต่ำกว่านี้ไม่ได้

// ตัวเลขเสียง → แท่งความดัง แท่งที่ดังสุด = 100 (คลิปที่อัดเบาก็ยังเห็นรูปร่าง)
export function computePeaks(samples, count = PEAK_COUNT) {
  const levels = []
  for (let i = 0; i < count; i++) {
    const from = Math.floor((i * samples.length) / count)
    const to = Math.max(from + 1, Math.floor(((i + 1) * samples.length) / count))
    let sum = 0
    let n = 0
    for (let j = from; j < to && j < samples.length; j++, n++) sum += samples[j] * samples[j]
    levels.push(n ? Math.sqrt(sum / n) : 0)
  }
  const loudest = Math.max(...levels)
  // เงียบทั้งคลิป = เส้นเรียบ ไม่ขยายเสียงซ่าขึ้นมาเป็นคลื่น
  if (loudest < 0.0005) return levels.map(() => 0)
  return levels.map((level) => Math.round((level / loudest) * 100))
}

async function decodePeaks(blob) {
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext
  const buffer = await new Offline(1, 1, DECODE_RATE).decodeAudioData(await blob.arrayBuffer())
  return computePeaks(mixToMono(Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i))))
}

// รอจนไม่ได้อัดอยู่ (ถอดไฟล์กินแรงเครื่อง ไม่ไปแย่งกับการอัด)
function whenNotRecording() {
  if (!isRecordingNow()) return Promise.resolve()
  return new Promise((resolve) => {
    const stop = onRecordingChange(() => {
      if (isRecordingNow()) return
      stop()
      resolve()
    })
  })
}

// ทำทีละไฟล์เรียงคิว เปิดโฟลเดอร์ใหญ่ๆ เครื่องจะได้ไม่กระตุก
let queue = Promise.resolve()
const waiting = new Map()

function loadPeaks(id) {
  if (waiting.has(id)) return waiting.get(id)
  const job = queue.then(async () => {
    const saved = await db.peaks.get(id)
    if (saved) return saved.values
    await whenNotRecording()
    const blob = (await db.audio.get(id))?.blob
    if (!blob || blob.size > MAX_BYTES) return null
    const values = await decodePeaks(blob)
    await db.peaks.put({ clipId: id, values })
    return values
  })
  waiting.set(id, job)
  queue = job.catch(() => {}).then(() => waiting.delete(id))
  return job
}

// แท่งความดังของคลิป/เสียงร้อง หรือ null ระหว่างรอ/ทำไม่ได้
// ready = มีไฟล์เสียงในเครื่องแล้ว, visible = แถวนี้อยู่บนจอ (แถวที่ยังไม่เลื่อนไปถึงยังไม่ต้องทำ)
export function usePeaks(id, { ready, visible }) {
  const [peaks, setPeaks] = useState(null)
  useEffect(() => {
    if (!ready || !visible) return
    let cancelled = false
    loadPeaks(id)
      .then((values) => {
        if (!cancelled) setPeaks(values)
      })
      .catch(() => {
        // ถอดไฟล์ชนิดนี้ไม่ได้ = ไม่มีคลื่น ยังเล่นได้ตามปกติ
      })
    return () => {
      cancelled = true
    }
  }, [id, ready, visible])
  return peaks
}
