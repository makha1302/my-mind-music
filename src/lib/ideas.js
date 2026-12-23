import { audioDuration, guessAudioType } from './audioFile'
import { db } from './db'
import { defaultFolderName } from './format'
import { requestSync } from './sync'

// ทุกฟังก์ชันที่แก้ข้อมูล: ตั้ง syncStatus 'local' (= ยังไม่ขึ้นคลาวด์) แล้วเรียก requestSync()

// ตะกร้าของเครื่องนี้ = คลิปที่ยังไม่มีโฟลเดอร์ และเกิดในตะกร้าปัจจุบันของเครื่องนี้ (sessionId ตรงกัน)
// ทุกตะกร้าที่จบจะถูกย้ายเข้าโฟลเดอร์เสมอ แต่ละเครื่องเลยมีตะกร้าเดียวตลอด
// ต้องแยกตามเครื่อง เพราะหลังซิงก์ เครื่องอื่นจะเห็นคลิปที่ยังไม่มีโฟลเดอร์ของเราด้วย
// ถ้าไม่แยก ไอแพดจะไปย้ายคลิปที่แอนดรอยด์ยังอัดอยู่เข้า "ลืมกดหมดไอเดีย"

const SESSION_KEY = 'currentSessionId'

// อ่าน id ของตะกร้าปัจจุบันโดยไม่สร้างใหม่ (null = เครื่องนี้ยังไม่มีตะกร้าที่เปิดอยู่)
function peekSessionId() {
  try {
    return localStorage.getItem(SESSION_KEY)
  } catch {
    return null
  }
}

// id ของตะกร้าปัจจุบัน ไม่มีก็สร้างใหม่ = เริ่มตะกร้าใหม่ตอนอัดคลิปแรก
export function currentSessionId() {
  try {
    let id = localStorage.getItem(SESSION_KEY)
    if (!id) {
      id = crypto.randomUUID()
      localStorage.setItem(SESSION_KEY, id)
    }
    return id
  } catch {
    // บางโหมด (เช่นหน้าต่างส่วนตัว) localStorage ใช้ไม่ได้ ก็ใช้ตะกร้าชั่วคราวไป
    return crypto.randomUUID()
  }
}

function startNewSession() {
  try {
    localStorage.removeItem(SESSION_KEY)
  } catch {
    // ไม่เป็นไร คลิปถัดไปจะได้ session ชั่วคราวแทน
  }
}

// คลิปที่ยังไม่มีโฟลเดอร์ ใหม่สุดอยู่บน
function getUnfiledClips(filter) {
  return db.clips
    .orderBy('createdAt')
    .reverse()
    // IndexedDB ทำ index กับค่า null ไม่ได้ เลยต้องกรองทีละแถวแทน (คลิปไม่เยอะ ไม่ช้า)
    .filter((clip) => clip.folderId == null && filter(clip))
    .toArray()
}

// คลิปในตะกร้าของเครื่องนี้
export function getBasketClips() {
  const sessionId = peekSessionId()
  return getUnfiledClips((clip) => clip.sessionId === sessionId)
}

// คลิปที่ยังไม่มีโฟลเดอร์แต่ไม่ใช่ของตะกร้าเครื่องนี้ = ตะกร้าของเครื่องอื่นที่ยังไม่กดหมดไอเดีย
// เครื่องนี้ฟังได้ เปลี่ยนชื่อได้ แต่ไม่ย้าย ให้เครื่องเจ้าของเป็นคนย้ายเอง
// รวม "คลิปหลงทาง" ด้วย: อยู่ในโฟลเดอร์ที่ถูกลบไปแล้ว (เช่นย้ายคลิปตอนออฟไลน์ ขณะที่อีกเครื่องลบโฟลเดอร์นั้น)
// ไม่งั้นคลิปจะไม่โผล่ที่ไหนเลย ผู้ใช้ย้ายเข้าโฟลเดอร์ใหม่ได้จากเมนู ⋯
export async function getOtherDeviceBasketClips() {
  const sessionId = peekSessionId()
  const folderIds = new Set(await db.folders.toCollection().primaryKeys())
  const clips = await db.clips.orderBy('createdAt').reverse().toArray()
  return clips.filter((clip) => {
    if (clip.status !== 'done') return false
    if (clip.folderId == null) return clip.sessionId !== sessionId
    return !folderIds.has(clip.folderId)
  })
}

// คลิปในโฟลเดอร์ ใหม่สุดอยู่บน
export function getFolderClips(folderId) {
  return db.clips.where('folderId').equals(folderId).reverse().sortBy('createdAt')
}

// โฟลเดอร์ทั้งหมดพร้อมจำนวนคลิป ใหม่สุดอยู่บน
// clips = ความยาวกับคีย์ของแต่ละคลิป (เก่า → ใหม่) ไว้วาดแถบย่อหน้าโฟลเดอร์
export async function getFoldersWithCounts() {
  const [folders, clips] = await Promise.all([
    db.folders.orderBy('createdAt').reverse().toArray(),
    db.clips.orderBy('createdAt').toArray(),
  ])
  const byFolder = {}
  for (const { id, folderId, duration, key } of clips) {
    if (folderId) (byFolder[folderId] ??= []).push({ id, duration, key })
  }
  return folders.map((folder) => {
    const inside = byFolder[folder.id] ?? []
    return { ...folder, clipCount: inside.length, clips: inside }
  })
}

async function createFolder(name, { isAuto = false } = {}) {
  const now = Date.now()
  const folder = {
    id: crypto.randomUUID(),
    name: name?.trim() || defaultFolderName(new Date(now)),
    isAuto,
    createdAt: now,
    updatedAt: now,
    syncStatus: 'local',
  }
  await db.folders.add(folder)
  return folder
}

// ปุ่ม "หมดไอเดีย": ย้ายทั้งตะกร้าเข้าโฟลเดอร์เดิม (folderId) หรือสร้างโฟลเดอร์ใหม่ (newFolderName)
// ทำใน transaction เดียว ถ้าพังกลางทางจะไม่มีโฟลเดอร์ว่างโผล่มา หรือคลิปย้ายไปครึ่งเดียว
export async function fileBasket({ folderId, newFolderName, isAuto = false }) {
  const sessionId = peekSessionId()
  await db.transaction('rw', db.folders, db.clips, async () => {
    const targetId = folderId ?? (await createFolder(newFolderName, { isAuto })).id
    // ย้ายเฉพาะตะกร้าของเครื่องนี้ และข้ามคลิปที่กำลังอัดอยู่ (ปกติปุ่มกดไม่ได้ระหว่างอัด แต่กันไว้ก่อน)
    await db.clips
      .filter((clip) => clip.folderId == null && clip.sessionId === sessionId && clip.status === 'done')
      .modify({ folderId: targetId, updatedAt: Date.now(), syncStatus: 'local' })
  })
  startNewSession()
  requestSync()
}

const AUTO_FOLDER_PATTERN = /^ลืมกดหมดไอเดีย (\d+)$/

// ลืมกด "หมดไอเดีย": ย้ายตะกร้าเข้า "ลืมกดหมดไอเดีย NN" แล้วคืนชื่อโฟลเดอร์
// เลขถัดไป = เลขมากสุดที่มีอยู่ + 1 (โฟลเดอร์ที่ถูกเปลี่ยนชื่อไปแล้วไม่นับ)
export async function fileForgottenBasket() {
  const autoFolders = await db.folders.filter((folder) => folder.isAuto).toArray()
  const numbers = autoFolders
    .map((folder) => folder.name.match(AUTO_FOLDER_PATTERN))
    .filter(Boolean)
    .map((match) => Number(match[1]))
  const next = Math.max(0, ...numbers) + 1
  const name = `ลืมกดหมดไอเดีย ${String(next).padStart(2, '0')}`
  await fileBasket({ newFolderName: name, isAuto: true })
  return name
}

export async function renameClip(id, name) {
  await db.clips.update(id, { name: name.trim(), updatedAt: Date.now(), syncStatus: 'local' })
  requestSync()
}

export async function renameFolder(id, name) {
  await db.folders.update(id, { name: name.trim(), updatedAt: Date.now(), syncStatus: 'local' })
  requestSync()
}

// ขั้นที่ 2: เก็บ BPM / Key ไว้กับคลิป (ทั้งผลวิเคราะห์ และค่าที่ผู้ใช้แก้เอง)
// ส่งเฉพาะฟิลด์ที่จะเปลี่ยน เช่น { bpm: 64 } ตอนกด ½
// bpmUnsure / keyUnsure = ตัววิเคราะห์ไม่ค่อยแน่ใจ (โชว์ "?" ต่อท้าย) เก็บแค่ในเครื่องนี้ ไม่ซิงก์
// ผู้ใช้ตั้งค่าเองเมื่อไหร่ = แน่ใจแล้ว ล้างเครื่องหมายออก
export async function setClipTempoKey(id, changes) {
  const patch = {}
  if ('bpm' in changes) {
    patch.bpm = changes.bpm == null ? null : Math.round(changes.bpm * 10) / 10
    patch.bpmUnsure = changes.bpmUnsure ?? false
  }
  if ('key' in changes) {
    patch.key = changes.key
    patch.keyUnsure = changes.keyUnsure ?? false
  }
  // ทำนองที่แกะได้ (เก็บแค่ในเครื่องนี้ ไม่ซิงก์ เครื่องอื่นกดวิเคราะห์ใหม่ได้)
  if ('melody' in changes) patch.melody = changes.melody
  await db.clips.update(id, { ...patch, updatedAt: Date.now(), syncStatus: 'local' })
  requestSync()
}

// ---------------------------------------------------------------------------
// ย้าย / ลบ
// ---------------------------------------------------------------------------

// ย้ายคลิปเดียวไปโฟลเดอร์อื่น (ไม่ย้ายกลับเข้าตะกร้า เพราะตะกร้าเป็นของ "รอบที่กำลังอัด" เท่านั้น)
export async function moveClipToFolder(id, folderId) {
  await db.clips.update(id, { folderId, updatedAt: Date.now(), syncStatus: 'local' })
  requestSync()
}

// จดคิวให้ซิงก์ไปลบบนคลาวด์ (แถว + ไฟล์เสียงถ้ามี)
function queueDeletion(remote, row, bucket) {
  return db.deletions.put({ id: row.id, remote, bucket: bucket ?? null, storagePath: row.storagePath ?? null, queuedAt: Date.now() })
}

// ลบคลิป: หายจากเครื่องทันที (ทั้งข้อมูลและไฟล์เสียง) แล้วซิงก์ไปลบบนคลาวด์
// ลิงก์ไปเพลงที่ผูกคลิปนี้ไว้หายไปด้วย (บนคลาวด์ฐานข้อมูลลบลิงก์ให้เองเมื่อคลิปถูกลบ)
export async function deleteClip(id) {
  await db.transaction('rw', [db.clips, db.audio, db.peaks, db.chunks, db.deletions, db.projectIdeas], async () => {
    const clip = await db.clips.get(id)
    if (!clip || clip.status === 'recording') return
    await queueDeletion('idea_clips', clip, 'idea-clips')
    await db.clips.delete(id)
    await db.audio.delete(id)
    await db.peaks.delete(id)
    await db.chunks.where('clipId').equals(id).delete()
    await db.projectIdeas.where('clipId').equals(id).delete()
  })
  requestSync()
}

// ลบโฟลเดอร์พร้อมคลิปทั้งหมดข้างใน
export async function deleteFolder(id) {
  const clips = await db.clips.where('folderId').equals(id).toArray()
  for (const clip of clips) await deleteClip(clip.id)
  await db.transaction('rw', db.folders, db.deletions, async () => {
    const folder = await db.folders.get(id)
    if (!folder) return
    await queueDeletion('idea_folders', folder)
    await db.folders.delete(id)
  })
  requestSync()
}

// ---------------------------------------------------------------------------
// ค้นหา
// ---------------------------------------------------------------------------

// ค้นคลิปจากชื่อ / Key / BPM เช่น "ฮุก", "A minor", "128" ใหม่สุดอยู่บน
export async function searchClips(text) {
  const query = text.trim().toLowerCase()
  if (!query) return []
  const clips = await db.clips.orderBy('createdAt').reverse().toArray()
  return clips.filter(
    (clip) =>
      clip.status === 'done' &&
      (clip.name.toLowerCase().includes(query) ||
        clip.key?.toLowerCase().includes(query) ||
        (clip.bpm != null && String(Math.round(clip.bpm)) === query)),
  )
}

// ---------------------------------------------------------------------------
// นำเข้าไฟล์เสียงจากเครื่อง (เช่นไอเดียเก่าที่อัดไว้ในแอปอื่น)
// ---------------------------------------------------------------------------

// ขนาดสูงสุดเท่ากับที่ bucket บนคลาวด์รับ (50MB)
export const MAX_IMPORT_BYTES = 50 * 1024 * 1024

// files = FileList จาก <input type="file"> / folderId = นำเข้าโฟลเดอร์นี้ (ไม่ส่ง = สร้างโฟลเดอร์ "นำเข้า ...")
// คืน { folderId, imported, skipped: [{ name, reason }] }
export async function importAudioFiles(files, { folderId } = {}) {
  const skipped = []
  const ready = []
  for (const file of files) {
    const mimeType = guessAudioType(file)
    if (!mimeType) skipped.push({ name: file.name, reason: 'ไม่ใช่ไฟล์เสียง' })
    else if (file.size > MAX_IMPORT_BYTES) skipped.push({ name: file.name, reason: 'ใหญ่เกิน 50MB' })
    else ready.push({ file, mimeType, duration: await audioDuration(file) })
  }
  if (ready.length === 0) return { folderId: folderId ?? null, imported: 0, skipped }

  const targetId = folderId ?? (await createFolder(`นำเข้า ${defaultFolderName(new Date())}`)).id
  const now = Date.now()
  await db.transaction('rw', db.clips, db.audio, async () => {
    for (const [index, { file, mimeType, duration }] of ready.entries()) {
      const id = crypto.randomUUID()
      await db.clips.add({
        id,
        // ไม่ใช่คลิปที่อัดในตะกร้า เลยให้ session ของตัวเอง (ไม่ไปปนตะกร้าเครื่องนี้)
        sessionId: crypto.randomUUID(),
        folderId: targetId,
        name: file.name.replace(/.[^.]+$/, '') || file.name,
        mimeType,
        duration,
        status: 'done',
        // ไฟล์แรกที่เลือกอยู่บนสุด (โฟลเดอร์เรียงใหม่สุดก่อน เลยให้ไฟล์หลังๆ เวลาเก่ากว่านิดหน่อย)
        createdAt: now - index,
        updatedAt: now - index,
        syncStatus: 'local',
      })
      await db.audio.put({ clipId: id, blob: new Blob([file], { type: mimeType }) })
    }
  })
  requestSync()
  return { folderId: targetId, imported: ready.length, skipped }
}
