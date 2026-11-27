import { useSyncExternalStore } from 'react'
import { db } from '../db'
import { setClipTempoKey } from '../ideas'
import { downloadAudio } from '../sync'
import { mixToMono } from './dsp.js'

// คลิปสั้นกว่านี้ / Key มั่นใจน้อยกว่านี้ = ติด "?" ให้ผู้ใช้เช็กอีกที
const UNSURE_SECONDS = 8
const UNSURE_KEY_CONFIDENCE = 0.2

// ฝั่งหน้าจอของตัววิเคราะห์ BPM + Key
// 1. เอาไฟล์เสียงของคลิป (ในเครื่อง หรือโหลดจากคลาวด์)
// 2. ถอดไฟล์เป็นตัวเลขเสียง (ต้องทำบนหน้าหลัก เพราะ Safari ถอดไฟล์ใน Worker ไม่ได้)
// 3. ส่งไปคำนวณใน Worker แล้วรอผล
// วิเคราะห์ทีละคลิปเรียงคิว ไม่ให้หลายคลิปแย่งกันจนเครื่องร้อน

// ถอดที่ 22050Hz (Safari รุ่นเก่ารับต่ำกว่านี้ไม่ได้) แล้ว Worker ลดเหลือ 16kHz เอง
const DECODE_RATE = 22050

async function decodeToMono(blob) {
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext
  const context = new Offline(1, 1, DECODE_RATE)
  const buffer = await context.decodeAudioData(await blob.arrayBuffer())
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i))
  return { samples: mixToMono(channels), sampleRate: buffer.sampleRate }
}

let worker = null
let nextId = 1
const pending = new Map()

function getWorker() {
  if (!worker) {
    // Vite รู้จักรูปแบบนี้ แล้วแยก worker.js เป็นไฟล์ของตัวเองให้ตอน build
    worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
    worker.onmessage = (event) => {
      const { id, result, error } = event.data
      const job = pending.get(id)
      pending.delete(id)
      if (error) job?.reject(new Error(error))
      else job?.resolve(result)
    }
  }
  return worker
}

function runInWorker(message) {
  return new Promise((resolve, reject) => {
    const id = nextId++
    pending.set(id, { resolve, reject })
    // ส่ง buffer แบบ "โอน" ไม่ต้องก๊อปตัวเลขเสียงเป็นล้านตัว
    getWorker().postMessage({ id, ...message }, [message.samples.buffer])
  })
}

export async function analyzeBlob(blob, options) {
  const { samples, sampleRate } = await decodeToMono(blob)
  return runInWorker({ samples, sampleRate, options })
}

// ห้องทดลอง: หลายการตั้งค่าในรอบเดียว (ดู analyzeVariants)
export async function analyzeBlobVariants(blob, variants) {
  const { samples, sampleRate } = await decodeToMono(blob)
  return runInWorker({ samples, sampleRate, variants })
}

export async function getClipAudio(clip) {
  const row = await db.audio.get(clip.id)
  if (row) return row.blob
  if (!navigator.onLine) throw new Error('คลิปนี้ยังไม่ได้โหลดลงเครื่อง ต้องต่อเน็ตก่อน')
  return downloadAudio(clip)
}

// ---------------------------------------------------------------------------
// คิว + สถานะ "กำลังวิเคราะห์" ให้หน้าจอไหนก็รู้ได้ (ปุ่มหมุนๆ ในรายการคลิป, แถบความคืบหน้าในโฟลเดอร์)
// ---------------------------------------------------------------------------

let queue = Promise.resolve()
let busyIds = new Set()
const listeners = new Set()

function setBusy(id, busy) {
  busyIds = new Set(busyIds)
  if (busy) busyIds.add(id)
  else busyIds.delete(id)
  listeners.forEach((listener) => listener())
}

function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useAnalyzingIds() {
  return useSyncExternalStore(subscribe, () => busyIds)
}

// วิเคราะห์ 1 คลิปแล้วเก็บผลไว้กับคลิป (ซิงก์ข้ามเครื่องเอง) คืนผลเต็ม
export function analyzeClip(clip) {
  setBusy(clip.id, true)
  const job = queue.then(async () => {
    try {
      const result = await analyzeBlob(await getClipAudio(clip))
      if (result.bpm == null && result.key == null) {
        throw new Error('ไม่ได้ยินเสียงร้องชัดๆ ในคลิปนี้ (สั้นไปหรือเบาไป)')
      }
      await setClipTempoKey(clip.id, {
        bpm: result.bpm,
        key: result.key,
        // เกณฑ์จาก tests/tune-confidence.mjs: ค่าความมั่นใจของ BPM แยกถูก/ผิดไม่ได้ เลยดูแค่ความยาวคลิป
        // (คลิปสั้นมีโน้ตให้จับจังหวะน้อย) ส่วน Key ตอบผิดส่วนใหญ่มีความมั่นใจต่ำกว่า 0.2
        bpmUnsure: result.bpm != null && result.durationSec < UNSURE_SECONDS,
        keyUnsure: result.key != null && result.keyConfidence < UNSURE_KEY_CONFIDENCE,
        melody: result.melody,
      })
      return result
    } finally {
      setBusy(clip.id, false)
    }
  })
  // คิวต้องเดินต่อแม้คลิปนี้พัง
  queue = job.catch(() => {})
  return job
}

// วิเคราะห์ทั้งโฟลเดอร์ เฉพาะคลิปที่ยังไม่มีผล onProgress(done, total) ทุกครั้งที่จบ 1 คลิป
export async function analyzeMissing(clips, onProgress) {
  const todo = clips.filter((clip) => clip.status === 'done' && clip.bpm == null && clip.key == null)
  let done = 0
  const failures = []
  onProgress?.(0, todo.length)
  for (const clip of todo) {
    try {
      await analyzeClip(clip)
    } catch (error) {
      failures.push({ clip, error })
    }
    onProgress?.(++done, todo.length)
  }
  return { total: todo.length, failures }
}
