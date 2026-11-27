import './helpers/browserEnv.js'
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { buildBackup, restoreBackup } from '../src/lib/backup.js'
import { db } from '../src/lib/db.js'
import { cancelScheduledSync } from '../src/lib/sync.js'

// สำรองแล้วกู้คืนต้องได้ของกลับมาครบ: ทุกตาราง + ไฟล์เสียง + ลายมือ

const AUDIO = new Uint8Array([10, 20, 30, 40, 50])

beforeEach(async () => {
  cancelScheduledSync()
  await db.delete()
  await db.open()
})

async function seed() {
  await db.folders.add({ id: 'f1', name: 'โฟลเดอร์', isAuto: false, createdAt: 1, updatedAt: 1, syncStatus: 'synced' })
  await db.clips.bulkAdd([
    { id: 'c1', sessionId: 's', folderId: 'f1', name: 'ฮุก', mimeType: 'audio/mp4', duration: 3, status: 'done', bpm: 128, key: 'A minor', createdAt: 2, updatedAt: 2, syncStatus: 'synced', storagePath: 'u/c1.m4a' },
    { id: 'c2', sessionId: 's', folderId: null, name: 'อยู่บนคลาวด์อย่างเดียว', mimeType: 'audio/mp4', duration: 3, status: 'done', createdAt: 3, updatedAt: 3, syncStatus: 'synced', storagePath: 'u/c2.m4a' },
    { id: 'rec', sessionId: 's', folderId: null, name: 'กำลังอัด', mimeType: 'audio/mp4', duration: 1, status: 'recording', createdAt: 4, updatedAt: 4, syncStatus: 'local' },
  ])
  await db.audio.put({ clipId: 'c1', blob: new Blob([AUDIO], { type: 'audio/mp4' }) })
  await db.projects.add({
    id: 'p1',
    title: 'เพลง',
    key: 'A minor',
    capo: 2,
    notesText: 'โน้ต',
    handwriting: { v: 1, width: 1000, rev: 'r', strokes: [{ c: '#fff', w: 3, p: [1, 2, 0.5] }] },
    deleted: false,
    createdAt: 5,
    updatedAt: 5,
    syncStatus: 'synced',
  })
  await db.chordItems.add({ id: 'ch1', projectId: 'p1', position: 0, instrument: 'guitar', voicing: [-1, 0, 2, 2, 1, 0], notes: [45], chosenName: 'Am', capoOverride: null, deleted: false, createdAt: 6, updatedAt: 6, syncStatus: 'synced' })
  await db.vocals.add({ id: 'v1', projectId: 'p1', name: 'take 1', mimeType: 'audio/webm', duration: 2, status: 'done', deleted: false, createdAt: 7, updatedAt: 7, syncStatus: 'synced', storagePath: 'u/v1.webm' })
  await db.audio.put({ clipId: 'v1', blob: new Blob([AUDIO], { type: 'audio/webm' }) })
  await db.projectIdeas.add({ id: 'l1', projectId: 'p1', clipId: 'c1', deleted: false, createdAt: 8, updatedAt: 8, syncStatus: 'synced' })
}

test('สำรองแล้วกู้คืนในเครื่องเปล่า ได้ของกลับมาครบ และรอซิงก์ขึ้นคลาวด์', async () => {
  await seed()
  const { file, counts, missingAudio } = await buildBackup()
  assert.equal(counts.clips, 2, 'ไม่เอาคลิปที่กำลังอัด')
  assert.equal(counts.audio, 2)
  assert.equal(missingAudio, 1, 'c2 อยู่บนคลาวด์อย่างเดียว')
  assert.match(file.name, /^my-mind-music-backup-\d{4}-\d{2}-\d{2}\.zip$/)

  await db.delete()
  await db.open()
  const { restored, audio } = await restoreBackup(file)
  cancelScheduledSync()
  assert.deepEqual(restored, { folders: 1, clips: 2, projects: 1, projectIdeas: 1, chordItems: 1, vocals: 1 })
  assert.equal(audio, 2)

  const clip = await db.clips.get('c1')
  assert.equal(clip.bpm, 128)
  assert.equal(clip.syncStatus, 'local')
  assert.equal(clip.storagePath, null, 'มีไฟล์ในไฟล์สำรอง → อัปใหม่ได้')
  assert.equal((await db.clips.get('c2')).storagePath, 'u/c2.m4a', 'ไม่มีไฟล์ในไฟล์สำรอง → ยังชี้ไฟล์บนคลาวด์เดิม')
  assert.deepEqual(new Uint8Array(await (await db.audio.get('c1')).blob.arrayBuffer()), AUDIO)
  assert.equal((await db.projects.get('p1')).handwriting.strokes.length, 1)
})

test('กู้คืนไม่ทับของในเครื่องที่ใหม่กว่า', async () => {
  await seed()
  const { file } = await buildBackup()
  await db.projects.update('p1', { title: 'ชื่อใหม่ในเครื่อง', updatedAt: 100 })
  const { restored } = await restoreBackup(file)
  cancelScheduledSync()
  assert.equal(restored.projects, 0)
  assert.equal((await db.projects.get('p1')).title, 'ชื่อใหม่ในเครื่อง')
})

test('ไฟล์ที่ไม่ใช่ไฟล์สำรอง → แจ้งชัดๆ ไม่พังเงียบ', async () => {
  const { zipSync, strToU8 } = await import('fflate')
  const bogus = new File([zipSync({ 'x.txt': strToU8('hi') })], 'x.zip')
  await assert.rejects(() => restoreBackup(bogus), /ไม่ใช่ไฟล์สำรอง/)
})

test('กู้คืนคลิปที่เพิ่งสั่งลบ (ยังรอลบบนคลาวด์) → ยกเลิกการลบ ไม่ถูกลบซ้ำตอนซิงก์', async () => {
  await seed()
  const { file } = await buildBackup()
  const { deleteClip } = await import('../src/lib/ideas.js')
  await deleteClip('c1')
  cancelScheduledSync()
  assert.equal(await db.deletions.count(), 1)
  await restoreBackup(file)
  cancelScheduledSync()
  assert.ok(await db.clips.get('c1'))
  assert.equal(await db.deletions.count(), 0)
})
