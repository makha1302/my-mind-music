import { db } from './db'
import { defaultClipName } from './format'
import { currentSessionId } from './ideas'
import { markRecording } from './recordingState'
import { requestSync } from './sync'

// ฟอร์แมตที่อยากได้ เรียงจากชอบที่สุด
// mp4/AAC เปิดได้ทุกเครื่องรวมถึงไอแพด ถ้าเครื่องไม่รองรับค่อยถอยไปใช้ webm/opus
const MIME_CANDIDATES = [
  'audio/mp4;codecs=mp4a.40.2',
  'audio/mp4',
  'audio/webm;codecs=opus',
  'audio/webm',
]

// ส่งชิ้นเสียงออกมาทุกกี่มิลลิวินาที = แอปตายกลางทางจะเสียเสียงไปไม่เกินเท่านี้
const CHUNK_MS = 1000

function pickMimeType() {
  return MIME_CANDIDATES.find((type) => MediaRecorder.isTypeSupported(type)) ?? ''
}

// กันจอดับระหว่างอัด (จอดับแล้วเบราว์เซอร์มักหยุดอัด)
// บางเครื่องไม่รองรับ ไม่เป็นไร อัดต่อได้
async function requestWakeLock() {
  try {
    return await navigator.wakeLock?.request('screen')
  } catch {
    return null
  }
}

// วัดความดังของเสียงที่เข้าไมค์ (0–1) ไว้โชว์วงแหวนรอบปุ่มอัด ให้รู้ว่าไมค์รับเสียงอยู่จริง
// ใช้ AudioContext แยกต่างหาก ถ้าสร้างไม่ได้หรือพัง ก็แค่ไม่มีวงแหวน การอัดไม่กระทบ
function createLevelMeter(stream) {
  try {
    const Context = window.AudioContext || window.webkitAudioContext
    const context = new Context()
    context.resume?.().catch(() => {})
    const analyser = context.createAnalyser()
    analyser.fftSize = 1024
    context.createMediaStreamSource(stream).connect(analyser)
    const samples = new Float32Array(analyser.fftSize)
    return {
      level() {
        analyser.getFloatTimeDomainData(samples)
        let sum = 0
        for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i]
        // rms ของเสียงพูด/ฮัมปกติประมาณ 0.02–0.2 ขยายให้เห็นชัดแล้วตัดที่ 1
        return Math.min(1, Math.sqrt(sum / samples.length) * 6)
      },
      close() {
        context.close().catch(() => {})
      },
    }
  } catch {
    return null
  }
}

// อัดได้ 2 แบบ ใช้ระบบเดียวกันทั้งหมด (ชิ้นละ 1 วินาที, กู้คลิปค้าง, ซิงก์)
// - 'clip'  = คลิปในห้องไอเดีย (ตาราง clips) เข้าตะกร้าของเครื่องนี้
// - 'vocal' = เสียงร้องในโปรเจกต์เพลง (ตาราง vocals) SPEC 4.4 ไม่ไปปนกับห้องไอเดีย
const TARGETS = {
  clip: {
    table: () => db.clips,
    fields: () => ({ sessionId: currentSessionId(), folderId: null }),
  },
  vocal: {
    table: () => db.vocals,
    fields: ({ projectId }) => ({ projectId, deleted: false }),
  },
}

// เริ่มอัด แล้วคืนตัวควบคุมที่มี stop()
// onStop(error) จะถูกเรียกเสมอเมื่อการอัดจบ ไม่ว่าผู้ใช้กดหยุดเอง หรือไมค์ถูกตัด (เช่นมีสายเข้า)
// error = มีปัญหาตอนเก็บเสียง (เช่น ที่เก็บเต็ม) เสียงบางช่วงอาจหาย ไม่มี = เก็บครบ
// kind = 'clip' (ค่าตั้งต้น) | 'vocal' (ต้องส่ง projectId มาด้วย)
// cancelled() = คืน true ถ้าไม่ต้องอัดแล้ว (ออกจากหน้าไประหว่างรอกดอนุญาตไมค์) → ปิดไมค์แล้วคืน null
export async function startRecording({ onStop, kind = 'clip', projectId, cancelled } = {}) {
  const target = TARGETS[kind]
  const table = target.table()
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('เบราว์เซอร์นี้อัดเสียงไม่ได้ (ต้องเปิดผ่าน https)')
  }

  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  if (cancelled?.()) {
    stream.getTracks().forEach((track) => track.stop())
    return null
  }
  const id = crypto.randomUUID()
  const now = Date.now()
  let recorder, mimeType
  try {
    const preferred = pickMimeType()
    recorder = new MediaRecorder(stream, preferred ? { mimeType: preferred } : undefined)
    mimeType = recorder.mimeType || preferred || 'audio/webm'

    // สร้างแถวคลิปก่อนเริ่มอัด ถ้าแอปตายกลางทาง ตอนเปิดใหม่จะรู้ว่ามีคลิปค้างอยู่
    await table.add({
      id,
      ...target.fields({ projectId }),
      name: defaultClipName(new Date(now)),
      mimeType,
      duration: 0,
      status: 'recording',
      createdAt: now,
      updatedAt: now,
      syncStatus: 'local',
    })
  } catch (error) {
    // เริ่มอัดไม่สำเร็จ (เครื่องไม่รองรับ / ที่เก็บเต็ม) → ปิดไมค์ ไม่ให้ไฟไมค์ค้าง
    stream.getTracks().forEach((track) => track.stop())
    throw error
  }

  const startedAt = performance.now()
  const elapsed = () => (performance.now() - startedAt) / 1000

  // ต่อคิวการเขียนเป็นสายเดียว ชิ้นเสียงจะลง DB ตามลำดับเสมอ
  let index = 0
  let writes = Promise.resolve()
  // เขียนชิ้นไหนพลาด (เช่น ที่เก็บในเครื่องเต็ม) จำไว้บอกตอนจบ แต่ชิ้นถัดไปยังพยายามเขียนต่อ
  let writeError

  recorder.ondataavailable = (event) => {
    if (event.data.size === 0) return
    const chunk = { clipId: id, index: index++, blob: event.data }
    const duration = elapsed()
    writes = writes.then(async () => {
      await db.chunks.add(chunk)
      // อัปเดตความยาวไปเรื่อยๆ ไว้ใช้ตอนกู้คลิปค้าง
      await table.update(id, { duration })
    }).catch((error) => {
      writeError ??= error
    })
  }

  const wakeLock = await requestWakeLock()
  const meter = createLevelMeter(stream)

  const done = new Promise((resolve) => {
    recorder.onstop = async () => {
      // ปิดไมค์ ไม่งั้นไฟไมค์บนจอจะค้าง
      stream.getTracks().forEach((track) => track.stop())
      markRecording(false)
      wakeLock?.release().catch(() => {})
      meter?.close()
      // ชิ้นสุดท้ายมาก่อน event stop เสมอ รอให้เขียนลง DB ครบก่อนประกอบไฟล์
      // ประกอบไม่สำเร็จ = คลิปยังค้างสถานะ recording → เปิดแอปครั้งหน้ากู้จากชิ้นที่เซฟไว้ให้เอง
      // ยังไงก็ต้องเรียก onStop ไม่งั้นปุ่มอัดค้างเป็น "กำลังหยุด" ตลอด
      let error
      try {
        await writes
        await finalizeClip(table, id, elapsed())
      } catch (finalizeError) {
        error = finalizeError
      }
      // อ่าน writeError หลังรอเขียนครบ (ชิ้นท้ายๆ อาจพลาดตอนรอ)
      onStop?.(writeError ?? error)
      resolve()
    }
  })

  recorder.start(CHUNK_MS)
  markRecording(true)

  return {
    id,
    startedAt,
    // ความดังตอนนี้ 0–1 (0 ตลอดถ้าวัดไม่ได้)
    level: () => {
      try {
        return meter?.level() ?? 0
      } catch {
        return 0
      }
    },
    stop() {
      if (recorder.state !== 'inactive') recorder.stop()
      return done
    },
  }
}

// เอาชิ้นเสียงทั้งหมดของคลิปมาต่อกันเป็นไฟล์เดียว แล้วเปลี่ยนสถานะเป็น done
// ทำใน transaction เดียว ถ้าพังกลางทางข้อมูลจะไม่ครึ่งๆ กลางๆ
// เสร็จแล้วสั่งซิงก์ คลิปจะขึ้นคลาวด์เองถ้าล็อกอินและมีเน็ต
async function finalizeClip(table, id, duration) {
  await assembleClip(table, id, duration)
  requestSync()
}

async function assembleClip(table, id, duration) {
  await db.transaction('rw', table, db.chunks, db.audio, async () => {
    const clip = await table.get(id)
    // กันการประกอบซ้ำ (เช่นถูกเรียกพร้อมกันสองที่)
    if (!clip || clip.status === 'done') return

    const chunks = await db.chunks.where('clipId').equals(id).sortBy('index')
    if (chunks.length === 0) {
      // แอปตายก่อนได้เสียงชิ้นแรก ไม่มีอะไรให้เก็บ
      await table.delete(id)
      return
    }

    const blob = new Blob(
      chunks.map((chunk) => chunk.blob),
      { type: clip.mimeType },
    )
    await db.audio.put({ clipId: id, blob })
    await db.chunks.where('clipId').equals(id).delete()
    await table.update(id, {
      status: 'done',
      duration: duration ?? clip.duration,
      updatedAt: Date.now(),
      syncStatus: 'local',
    })
  })
}

// เรียกตอนเปิดแอป: คลิปที่ยังค้างสถานะ recording = แอปตายระหว่างอัด
// ประกอบไฟล์จากชิ้นที่เซฟไว้แล้ว ใช้ความยาวล่าสุดที่จดไว้
let recovery = null
export function recoverUnfinishedClips() {
  // เรียกกี่ครั้งก็ทำจริงแค่ครั้งเดียว (React StrictMode ใน dev จะเรียก effect สองรอบ)
  recovery ??= (async () => {
    for (const table of [db.clips, db.vocals]) {
      const stuck = await table.where('status').equals('recording').toArray()
      for (const clip of stuck) {
        await finalizeClip(table, clip.id, clip.duration)
      }
    }
  })()
  return recovery
}
