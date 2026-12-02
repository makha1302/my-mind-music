import { strFromU8, strToU8, unzip, zip } from 'fflate'
import { baseType, fileExtension } from './audioFile'
import { db } from './db'
import { downloadAudio, requestSync } from './sync'

// สำรองข้อมูลทั้งแอปเป็นไฟล์ .zip เดียว (กันเหนียว เผื่อคลาวด์มีปัญหา หรืออยากย้ายไปที่อื่น)
// ข้างใน:
//   data.json        ← ทุกแถวของทุกตาราง (คลิป โฟลเดอร์ เพลง คอร์ด ลายมือ เสียงร้อง ลิงก์)
//   audio/<id>.m4a   ← ไฟล์เสียงคลิปและเสียงร้อง
// zip แบบไม่บีบอัด (level 0) เพราะไฟล์เสียงบีบมาแล้ว บีบซ้ำได้ไม่คุ้มเวลา

const TABLES = ['folders', 'clips', 'projects', 'projectIdeas', 'chordItems', 'vocals']
const AUDIO_TABLES = { clips: 'idea-clips', vocals: 'project-vocals' }
const APP_TAG = 'my-mind-music-backup'

const zipAsync = (files) =>
  new Promise((resolve, reject) => zip(files, { level: 0 }, (error, data) => (error ? reject(error) : resolve(data))))
const unzipAsync = (bytes) =>
  new Promise((resolve, reject) => unzip(bytes, (error, data) => (error ? reject(error) : resolve(data))))

const backupDate = () => new Date().toISOString().slice(0, 10)

// ขนาดโดยประมาณ (MB) ของไฟล์เสียงที่อยู่ในเครื่อง ไว้เตือนก่อนสำรอง (ทั้งไฟล์ต้องสร้างในหน่วยความจำ)
export async function estimateBackupMB() {
  let bytes = 0
  await db.audio.each((row) => {
    bytes += row.blob?.size ?? 0
  })
  return bytes / 1024 / 1024
}

// includeCloudOnly = ไฟล์เสียงที่อยู่บนคลาวด์อย่างเดียว (ยังไม่เคยโหลดลงเครื่องนี้) โหลดมาใส่ด้วย
// onProgress(text) = บอกความคืบหน้า
// คืน { file, counts, missingAudio }
export async function buildBackup({ includeCloudOnly = false, onProgress } = {}) {
  const tables = {}
  const counts = {}
  for (const name of TABLES) {
    // ไม่เก็บสถานะซิงก์ (เป็นของเครื่องนี้เครื่องเดียว)
    tables[name] = (await db[name].toArray()).filter((row) => row.status !== 'recording').map(({ syncStatus: _syncStatus, syncedBase: _syncedBase, ...row }) => row)
    counts[name] = tables[name].length
  }

  const files = {}
  let missingAudio = 0
  let audioCount = 0
  for (const [name, bucket] of Object.entries(AUDIO_TABLES)) {
    for (const row of tables[name]) {
      let blob = (await db.audio.get(row.id))?.blob
      if (!blob && includeCloudOnly && row.storagePath && navigator.onLine) {
        onProgress?.(`กำลังโหลด "${row.name}" จากคลาวด์...`)
        blob = await downloadAudio(row, bucket).catch(() => null)
      }
      if (!blob) {
        missingAudio++
        continue
      }
      files[`audio/${row.id}.${fileExtension(row.mimeType)}`] = new Uint8Array(await blob.arrayBuffer())
      audioCount++
    }
  }
  counts.audio = audioCount

  onProgress?.('กำลังรวมเป็นไฟล์เดียว...')
  const data = { app: APP_TAG, version: 1, exportedAt: new Date().toISOString(), tables }
  files['data.json'] = strToU8(JSON.stringify(data))
  const bytes = await zipAsync(files)
  const file = new File([bytes], `my-mind-music-backup-${backupDate()}.zip`, { type: 'application/zip' })
  return { file, counts, missingAudio }
}

// กู้คืนจากไฟล์สำรอง: รวมเข้ากับของที่มีอยู่ (ไม่ลบอะไรในเครื่อง)
// แถวไหนในเครื่องใหม่กว่าไฟล์สำรอง → เก็บของในเครื่องไว้ / ไม่มีหรือเก่ากว่า → ใช้ของในไฟล์
// ทุกแถวที่กู้มาถูกตั้งเป็น 'local' ให้ซิงก์ขึ้นคลาวด์อีกรอบ (เผื่อคลาวด์หายไป ไฟล์เสียงจะถูกอัปใหม่ด้วย)
// คืน { restored: { ตาราง: จำนวน }, audio }
export async function restoreBackup(file) {
  const entries = await unzipAsync(new Uint8Array(await file.arrayBuffer()))
  if (!entries['data.json']) throw new Error('ไม่ใช่ไฟล์สำรองของแอปนี้ (ไม่มี data.json)')
  const data = JSON.parse(strFromU8(entries['data.json']))
  if (data.app !== APP_TAG) throw new Error('ไม่ใช่ไฟล์สำรองของแอปนี้')

  // ไฟล์เสียงในไฟล์สำรอง: id → bytes
  const audioById = new Map()
  for (const [path, bytes] of Object.entries(entries)) {
    const match = path.match(/^audio\/([^/.]+)\.[^/]+$/)
    if (match) audioById.set(match[1], bytes)
  }

  const restored = {}
  let audio = 0
  await db.transaction('rw', [...TABLES.map((name) => db[name]), db.audio, db.deletions], async () => {
    for (const name of TABLES) {
      restored[name] = 0
      for (const row of data.tables?.[name] ?? []) {
        if (!row?.id) continue
        const local = await db[name].get(row.id)
        if (local && local.updatedAt >= row.updatedAt) continue
        const bytes = audioById.get(row.id)
        // มีไฟล์เสียงในไฟล์สำรอง → ลบ storagePath ให้อัปไฟล์ใหม่ตอนซิงก์ (อัปทับได้ ไม่เสียหายถ้ายังมีอยู่บนคลาวด์)
        const next = { ...row, syncStatus: 'local', ...(bytes ? { storagePath: null } : {}) }
        await db[name].put(next)
        // เพิ่งสั่งลบไปแต่ยังลบบนคลาวด์ไม่ทัน → ยกเลิกการลบ (ไม่งั้นซิงก์รอบหน้าจะลบทิ้งอีก)
        await db.deletions.delete(row.id)
        restored[name]++
        if (bytes && AUDIO_TABLES[name] && !(await db.audio.get(row.id))) {
          await db.audio.put({ clipId: row.id, blob: new Blob([bytes], { type: baseType(row.mimeType) }) })
          audio++
        }
      }
    }
  })
  requestSync()
  return { restored, audio }
}
