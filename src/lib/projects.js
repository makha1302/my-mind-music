import { db } from './db'
import { defaultFolderName } from './format'
import { docPages } from './handwriting'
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

// เพลงทั้งหมด + คอร์ดตามลำดับ ไว้โชว์บนการ์ดเพลง (อ่านคอร์ดทุกเพลงทีเดียว ไม่ไล่ถามทีละเพลง)
export async function getProjectsWithChords() {
  const [projects, items] = await Promise.all([
    getProjects(),
    db.chordItems.filter((item) => alive(item) && validVoicing(item.voicing)).toArray(),
  ])
  const byProject = {}
  for (const item of items.sort((a, b) => a.position - b.position)) {
    ;(byProject[item.projectId] ??= []).push(item)
  }
  return projects.map((project) => ({ ...project, chords: byProject[project.id] ?? [] }))
}

export async function createProject(title) {
  const now = Date.now()
  const project = {
    id: crypto.randomUUID(),
    title: title?.trim() || `เพลงใหม่ ${defaultFolderName(new Date(now))}`,
    key: null,
    capo: 0,
    bpm: null,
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

// changes: { title, key, capo, bpm, notesText, handwriting } อย่างใดอย่างหนึ่งหรือหลายอย่าง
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

// ท่าจับที่ใช้ได้: อาร์เรย์ 6 สาย ตัวเลขช่อง -1 ถึง 24 (ข้อมูลเสีย/ซิงก์มาไม่ครบ = ข้าม ไม่ให้หน้าคอร์ดพัง)
const validVoicing = (voicing) =>
  Array.isArray(voicing) && voicing.length === 6 && voicing.every((fret) => Number.isInteger(fret) && fret >= -1 && fret <= 24)

export async function getChords(projectId) {
  const items = await db.chordItems
    .where('projectId')
    .equals(projectId)
    .filter((item) => alive(item) && validVoicing(item.voicing))
    .toArray()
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

// ---------------------------------------------------------------------------
// เปลี่ยนคีย์ทั้งเพลง (ร้องแล้วสูง/ต่ำไป)
// mode 'shapes' = เปลี่ยนท่าคอร์ดทุกตัวเป็นคีย์ใหม่ / 'capo' = ท่าเดิม ขยับ capo แทน
// ---------------------------------------------------------------------------

export async function transposeSong(projectId, semitones, mode) {
  const { capoForTranspose, transposeChord, transposeKey } = await import('./music/transpose.js')
  const project = await db.projects.get(projectId)
  if (!project || !semitones) return
  const chords = await getChords(projectId)
  await db.transaction('rw', db.projects, db.chordItems, async () => {
    const projectChanges = { key: transposeKey(project.key, semitones) ?? project.key }
    if (mode === 'capo') {
      const capo = capoForTranspose(project.capo, semitones)
      if (capo == null) throw new Error('capo ต้องอยู่ระหว่าง 0–12')
      projectChanges.capo = capo
      // คอร์ดที่ตั้ง capo เฉพาะตัวไว้ ขยับตามด้วย (ถ้ายังอยู่ในช่วง)
      for (const chord of chords) {
        if (chord.capoOverride == null) continue
        const override = capoForTranspose(chord.capoOverride, semitones)
        await db.chordItems.update(chord.id, { capoOverride: override, ...stamp() })
      }
    } else {
      for (const chord of chords) {
        const next = transposeChord(chord, semitones)
        if (!next) continue
        await db.chordItems.update(chord.id, { ...next, notes: voicingToMidi(next.voicing), ...stamp() })
      }
    }
    await db.projects.update(projectId, { ...projectChanges, ...stamp() })
  })
  requestSync()
}

// เพลงทั้งเพลงเป็นข้อความ (ส่งให้เพื่อน/จดไว้ที่อื่น): ชื่อ, Key, Capo, ทางเดินคอร์ด, ข้อความที่พิมพ์บนหน้า, โน้ต
export async function songAsText(projectId) {
  const { chordDisplayName } = await import('./music/chords.js')
  const project = await db.projects.get(projectId)
  if (!project) return ''
  const chords = await getChords(projectId)
  const lines = [project.title]
  const info = [project.key && `Key: ${project.key}`, project.bpm && `BPM: ${project.bpm}`, project.capo ? `Capo: ${project.capo}` : null].filter(Boolean)
  if (info.length) lines.push(info.join(' · '))
  if (chords.length) {
    const shapes = chords.map((chord) => chordDisplayName(chord, chord.capoOverride ?? project.capo ?? 0))
    lines.push('', `คอร์ด: ${shapes.map((s) => s.shape).join(' → ')}`)
    if (project.capo) lines.push(`(เสียงจริง: ${shapes.map((s) => s.sounding ?? s.shape).join(' → ')})`)
  }
  // ข้อความที่พิมพ์บนหน้าลายมือ เรียงจากบนลงล่าง (ลายมือเป็นรูปวาด แปลงเป็นข้อความไม่ได้)
  // หลายหน้า: เรียงตามหน้า คั่นหน้าด้วยบรรทัดว่าง
  for (const page of docPages(project.handwriting)) {
    const typed = [...page.texts].sort((a, b) => a.y - b.y || a.x - b.x).map((text) => text.v)
    if (typed.length) lines.push('', ...typed)
  }
  if (project.notesText?.trim()) lines.push('', project.notesText.trim())
  return lines.join('\n')
}

// ใส่คอร์ดที่แนะนำจากทำนองของคลิป ต่อท้ายทางเดินคอร์ดของเพลง (คอร์ดซ้ำติดกันรวมเป็นตัวเดียว)
// คืนจำนวนคอร์ดที่ใส่ (0 = คลิปยังไม่มีทำนอง/คีย์ ให้กดวิเคราะห์ก่อน)
export async function addSuggestedChords(projectId, clip) {
  const { suggestChords } = await import('./music/harmonize.js')
  const { voicingsForChordName } = await import('./music/chordShapes.js')
  const names = suggestChords(clip.melody, clip.key, clip.bpm)
    .map((chord) => chord.name)
    .filter((name, i, all) => i === 0 || name !== all[i - 1])
  let added = 0
  for (const name of names) {
    const voicing = voicingsForChordName(name)[0]?.voicing
    if (!voicing) continue
    await addChord(projectId, { voicing, chosenName: name })
    added++
  }
  return added
}
