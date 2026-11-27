import { db } from './db'
import { defaultFolderName } from './format'
import { voicingToMidi } from './music/guitar.js'
import { requestSync } from './sync'

// ข้อมูลห้องแต่งเพลง (SPEC 4) ทำงานในเครื่องก่อนเสมอ แล้วซิงก์ขึ้นคลาวด์ทีหลัง (เหมือนห้องไอเดีย)
// กติกาเดียวกันทั้งไฟล์: ทุกครั้งที่แก้ → updatedAt ใหม่ + syncStatus 'local' + requestSync()
// ลบ = ตั้ง deleted: true (ซ่อน) ไม่ลบแถวทิ้ง เครื่องอื่นจะได้รู้ว่าถูกลบ

const stamp = () => ({ updatedAt: Date.now(), syncStatus: 'local' })
const alive = (row) => !row.deleted

async function touch(table, id, changes) {
  await table.update(id, { ...changes, ...stamp() })
  requestSync()
}

// ---------------------------------------------------------------------------
// โปรเจกต์
// ---------------------------------------------------------------------------

// เพลงทั้งหมด แก้ล่าสุดอยู่บน
export function getProjects() {
  return db.projects.orderBy('updatedAt').reverse().filter(alive).toArray()
}

export async function createProject(title) {
  const now = Date.now()
  const project = {
    id: crypto.randomUUID(),
    title: title?.trim() || `เพลงใหม่ ${defaultFolderName(new Date(now))}`,
    key: null,
    capo: 0,
    notesText: '',
    handwriting: null,
    deleted: false,
    createdAt: now,
    ...stamp(),
  }
  await db.projects.add(project)
  requestSync()
  return project
}

// changes: { title, key, capo, notesText, handwriting } อย่างใดอย่างหนึ่งหรือหลายอย่าง
export function updateProject(id, changes) {
  return touch(db.projects, id, changes)
}

export function deleteProject(id) {
  return touch(db.projects, id, { deleted: true })
}

// ถังขยะ: เพลงที่ลบไป (ข้อมูลยังอยู่ครบ เพราะลบแบบซ่อน) กู้คืนได้ทุกเครื่อง
export function getDeletedProjects() {
  return db.projects
    .orderBy('updatedAt')
    .reverse()
    .filter((project) => project.deleted)
    .toArray()
}

export function restoreProject(id) {
  return touch(db.projects, id, { deleted: false })
}

// ---------------------------------------------------------------------------
// ทางเดินคอร์ด (SPEC 4.3) เรียงตาม position (0, 1, 2, ...)
// ---------------------------------------------------------------------------

export async function getChords(projectId) {
  const items = await db.chordItems.where('projectId').equals(projectId).filter(alive).toArray()
  return items.sort((a, b) => a.position - b.position)
}

// chord = { voicing, chosenName } จากแผ่นเลือกคอร์ด
export async function addChord(projectId, chord) {
  const existing = await getChords(projectId)
  const now = Date.now()
  await db.chordItems.add({
    id: crypto.randomUUID(),
    projectId,
    position: existing.length ? existing[existing.length - 1].position + 1 : 0,
    instrument: 'guitar',
    voicing: chord.voicing,
    // เก็บโน้ตแยกจากท่าจับไว้ด้วย (SPEC 7) วันหน้าเพิ่มเปียโนจะได้ไม่ต้องรื้อ
    notes: voicingToMidi(chord.voicing),
    chosenName: chord.chosenName ?? null,
    capoOverride: null,
    deleted: false,
    createdAt: now,
    ...stamp(),
  })
  requestSync()
}

// changes: { voicing, chosenName } (แก้ท่า) หรือ { capoOverride } (capo เฉพาะคอร์ดนี้, null = ใช้ของโปรเจกต์)
export function updateChord(id, changes) {
  const patch = { ...changes }
  if (changes.voicing) patch.notes = voicingToMidi(changes.voicing)
  return touch(db.chordItems, id, patch)
}

export function deleteChord(id) {
  return touch(db.chordItems, id, { deleted: true })
}

// เรียงคอร์ดใหม่ทั้งชุดตามลำดับ id ที่ส่งมา (ใช้ตอนลากวาง) แก้เฉพาะตัวที่ตำแหน่งเปลี่ยน
export async function reorderChords(orderedIds) {
  await db.transaction('rw', db.chordItems, async () => {
    for (let position = 0; position < orderedIds.length; position++) {
      const chord = await db.chordItems.get(orderedIds[position])
      if (chord && chord.position !== position) {
        await db.chordItems.update(chord.id, { position, ...stamp() })
      }
    }
  })
  requestSync()
}

// เลื่อนคอร์ดขึ้น (-1) / ลง (+1) หนึ่งตำแหน่ง: สลับ position กับตัวข้างๆ
export async function moveChord(projectId, id, direction) {
  const chords = await getChords(projectId)
  const index = chords.findIndex((chord) => chord.id === id)
  const other = chords[index + direction]
  if (index < 0 || !other) return
  await db.transaction('rw', db.chordItems, async () => {
    await db.chordItems.update(id, { position: other.position, ...stamp() })
    await db.chordItems.update(other.id, { position: chords[index].position, ...stamp() })
  })
  requestSync()
}

// ---------------------------------------------------------------------------
// เสียงร้องในโปรเจกต์ (SPEC 4.4) — อัดผ่าน startRecording({ kind: 'vocal', projectId })
// ---------------------------------------------------------------------------

export async function getVocals(projectId) {
  const vocals = await db.vocals.where('projectId').equals(projectId).filter(alive).toArray()
  return vocals.sort((a, b) => b.createdAt - a.createdAt)
}

export function renameVocal(id, name) {
  return touch(db.vocals, id, { name: name.trim() })
}

export function deleteVocal(id) {
  return touch(db.vocals, id, { deleted: true })
}

// ---------------------------------------------------------------------------
// คลิปจากห้องไอเดียที่ผูกกับเพลง (SPEC 4.5) หลายต่อหลาย
// ---------------------------------------------------------------------------

export async function getLinkedClips(projectId) {
  const links = await db.projectIdeas.where('projectId').equals(projectId).filter(alive).toArray()
  const clips = await db.clips.bulkGet(links.map((link) => link.clipId))
  return clips.filter(Boolean).sort((a, b) => b.createdAt - a.createdAt)
}

export async function getLinkedClipIds(projectId) {
  const links = await db.projectIdeas.where('projectId').equals(projectId).filter(alive).toArray()
  return new Set(links.map((link) => link.clipId))
}

// ผูก/เลิกผูก ถ้าเคยผูกแล้วเลิก (แถว deleted) เอาแถวเดิมกลับมา ไม่สร้างแถวซ้ำ
export async function setClipLinked(projectId, clipId, linked) {
  const existing = await db.projectIdeas
    .where('projectId')
    .equals(projectId)
    .filter((link) => link.clipId === clipId)
    .first()
  if (existing) {
    if (existing.deleted === !linked) return
    await touch(db.projectIdeas, existing.id, { deleted: !linked })
    return
  }
  if (!linked) return
  const now = Date.now()
  await db.projectIdeas.add({ id: crypto.randomUUID(), projectId, clipId, deleted: false, createdAt: now, ...stamp() })
  requestSync()
}

// เพลงที่คลิปนี้ถูกผูกอยู่ (ไว้โชว์ในห้องไอเดียทีหลังได้)
export async function getProjectsForClip(clipId) {
  const links = await db.projectIdeas.where('clipId').equals(clipId).filter(alive).toArray()
  const projects = await db.projects.bulkGet(links.map((link) => link.projectId))
  return projects.filter((project) => project && alive(project))
}
