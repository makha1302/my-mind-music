import './helpers/browserEnv.js'
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { db } from '../src/lib/db.js'
import { deleteClip } from '../src/lib/ideas.js'
import { setSupabaseClientForTests } from '../src/lib/supabase.js'
import { cancelScheduledSync, syncNow } from '../src/lib/sync.js'
import { createFakeSupabase } from './helpers/fakeSupabase.js'

// เทสระบบซิงก์ทั้งรอบ: IndexedDB ปลอม (ในเครื่อง) ↔ Supabase ปลอม (คลาวด์)
// ครอบคลุมกติกาที่เคยพลาด/เสี่ยง: แก้ระหว่างอัป, ใครแก้ทีหลังชนะ, ลบ, ยังไม่รัน SQL ใหม่

const iso = (ms) => new Date(ms).toISOString()
const AUDIO = new Uint8Array([1, 2, 3, 4])

function localClip(id, extra = {}) {
  return {
    id,
    sessionId: 's1',
    folderId: null,
    name: `clip ${id}`,
    mimeType: 'audio/mp4;codecs=mp4a.40.2',
    duration: 3,
    status: 'done',
    createdAt: 1000,
    updatedAt: 1000,
    syncStatus: 'local',
    ...extra,
  }
}

function cloudClip(id, extra = {}) {
  return {
    id,
    session_id: 's1',
    folder_id: null,
    name: `clip ${id}`,
    storage_path: `user-1/${id}.m4a`,
    mime_type: 'audio/mp4',
    duration: 3,
    bpm: null,
    key: null,
    created_at: iso(1000),
    updated_at: iso(1000),
    ...extra,
  }
}

let cloud
async function useCloud(options) {
  cloud = createFakeSupabase(options)
  setSupabaseClientForTests(cloud)
  return cloud
}

beforeEach(async () => {
  cancelScheduledSync()
  await db.delete()
  await db.open()
  localStorage.clear()
  await useCloud()
})

test('คลิปใหม่ขึ้นคลาวด์: อัปไฟล์ครั้งเดียว ตัด codecs ออกจากชนิดไฟล์ แล้วกลายเป็น synced', async () => {
  await db.clips.add(localClip('c1'))
  await db.audio.put({ clipId: 'c1', blob: AUDIO })
  await syncNow()

  const row = cloud.tables.idea_clips.find((r) => r.id === 'c1')
  assert.equal(row.storage_path, 'user-1/c1.m4a')
  assert.equal(row.mime_type, 'audio/mp4;codecs=mp4a.40.2')
  assert.ok(cloud.files['idea-clips:user-1/c1.m4a'])
  assert.equal((await db.clips.get('c1')).syncStatus, 'synced')

  // ซิงก์อีกรอบ: ไม่อัปไฟล์ซ้ำ
  await syncNow()
  assert.equal(cloud.calls.filter((c) => c.startsWith('upload')).length, 1)
})

test('เปลี่ยนชื่อระหว่างกำลังอัปไฟล์ ชื่อใหม่ไม่หาย และรอบหน้าไม่อัปไฟล์ซ้ำ', async () => {
  await useCloud({
    onUpload: () => db.clips.update('c1', { name: 'ท่อนฮุก', updatedAt: 2000, syncStatus: 'local' }),
  })
  await db.clips.add(localClip('c1'))
  await db.audio.put({ clipId: 'c1', blob: AUDIO })

  await syncNow()
  const local = await db.clips.get('c1')
  assert.equal(local.name, 'ท่อนฮุก')
  assert.equal(local.syncStatus, 'local', 'ยังต้องเป็น local เพราะชื่อใหม่ยังไม่ขึ้น')

  await syncNow()
  assert.equal(cloud.tables.idea_clips.find((r) => r.id === 'c1').name, 'ท่อนฮุก')
  assert.equal((await db.clips.get('c1')).syncStatus, 'synced')
  assert.equal(cloud.calls.filter((c) => c.startsWith('upload')).length, 1)
})

test('ข้อ 5.1: อีกเครื่องแก้ทีหลังชนะ เครื่องที่เพิ่งกลับมาออนไลน์ไม่ส่งชื่อเก่าไปทับ', async () => {
  await db.folders.add({ id: 'f1', name: 'A', isAuto: false, createdAt: 1000, updatedAt: 1500, syncStatus: 'local' })
  cloud.tables.idea_folders = [{ id: 'f1', name: 'I', is_auto: false, created_at: iso(1000), updated_at: iso(3000) }]

  await syncNow()
  const local = await db.folders.get('f1')
  assert.equal(local.name, 'I')
  assert.equal(local.syncStatus, 'synced')
  assert.equal(cloud.tables.idea_folders[0].name, 'I')
  assert.ok(!cloud.calls.some((c) => c.startsWith('upsert idea_folders')))
})

test('เครื่องนี้แก้ทีหลัง → ส่งขึ้นไปทับของเก่าบนคลาวด์', async () => {
  await db.folders.add({ id: 'f1', name: 'ใหม่', isAuto: false, createdAt: 1000, updatedAt: 5000, syncStatus: 'local' })
  cloud.tables.idea_folders = [{ id: 'f1', name: 'เก่า', is_auto: false, created_at: iso(1000), updated_at: iso(3000) }]
  await syncNow()
  assert.equal(cloud.tables.idea_folders[0].name, 'ใหม่')
})

test('ยังไม่รัน SQL 0002: ห้องไอเดียซิงก์ได้ปกติ ส่วนเพลงรอในเครื่อง', async () => {
  await useCloud({ missing: ['projects', 'project_ideas', 'chord_items', 'project_vocals'] })
  await db.clips.add(localClip('c1'))
  await db.audio.put({ clipId: 'c1', blob: AUDIO })
  await db.projects.add({ id: 'p1', title: 'เพลง', capo: 0, notesText: '', handwriting: null, deleted: false, createdAt: 1000, updatedAt: 1000, syncStatus: 'local' })

  await syncNow()
  assert.equal((await db.clips.get('c1')).syncStatus, 'synced')
  assert.equal((await db.projects.get('p1')).syncStatus, 'local')

  // รัน SQL แล้ว → รอบถัดไปเพลงขึ้นเอง
  cloud.missing.clear()
  await syncNow()
  assert.equal((await db.projects.get('p1')).syncStatus, 'synced')
  assert.equal(cloud.tables.projects[0].title, 'เพลง')
})

test('ลบคลิป: ลบบนคลาวด์ทั้งแถวและไฟล์ และไม่ถูกดึงกลับมา', async () => {
  cloud.tables.idea_clips = [cloudClip('c1')]
  cloud.files['idea-clips:user-1/c1.m4a'] = AUDIO
  await db.clips.add(localClip('c1', { syncStatus: 'synced', storagePath: 'user-1/c1.m4a' }))

  await deleteClip('c1')
  cancelScheduledSync()
  await syncNow()

  assert.deepEqual(cloud.tables.idea_clips, [])
  assert.equal(cloud.files['idea-clips:user-1/c1.m4a'], undefined)
  assert.equal(await db.clips.get('c1'), undefined)
  assert.equal(await db.deletions.count(), 0)
})

test('ลบบนคลาวด์ไม่สำเร็จ: คลิปที่ลบไปแล้วไม่เด้งกลับมา และรอลองใหม่รอบหน้า', async () => {
  cloud.tables.idea_clips = [cloudClip('c1')]
  await db.clips.add(localClip('c1', { syncStatus: 'synced', storagePath: 'user-1/c1.m4a' }))
  const realFrom = cloud.from.bind(cloud)
  cloud.from = (table) => {
    const api = realFrom(table)
    if (table === 'idea_clips') api.delete = () => ({ eq: async () => ({ error: { message: 'network' } }) })
    return api
  }

  await deleteClip('c1')
  cancelScheduledSync()
  await syncNow()
  assert.equal(await db.clips.get('c1'), undefined, 'ต้องไม่ถูกดึงกลับมา')
  assert.equal(await db.deletions.count(), 1, 'ยังอยู่ในคิว')

  cloud.from = realFrom
  await syncNow()
  assert.deepEqual(cloud.tables.idea_clips, [])
  assert.equal(await db.deletions.count(), 0)
})

test('อีกเครื่องลบคลิป → เครื่องนี้ลบตาม (เฉพาะบัญชีเดิมกับรอบก่อน) ส่วนคลิปที่ยังไม่ขึ้นไม่โดนลบ', async () => {
  await db.clips.bulkAdd([
    localClip('gone', { syncStatus: 'synced', storagePath: 'user-1/gone.m4a' }),
    localClip('fresh'),
  ])
  await db.audio.bulkPut([
    { clipId: 'gone', blob: AUDIO },
    { clipId: 'fresh', blob: AUDIO },
  ])

  // รอบก่อนเป็นอีกบัญชี → ห้ามลบอะไร
  localStorage.setItem('lastSyncUserId', 'someone-else')
  await syncNow()
  assert.ok(await db.clips.get('gone'))

  // บัญชีเดิม → ลบตาม
  await syncNow()
  assert.equal(await db.clips.get('gone'), undefined)
  assert.equal(await db.audio.get('gone'), undefined)
  assert.equal((await db.clips.get('fresh')).syncStatus, 'synced')
})

test('ลายมือ: ดึงเต็มเฉพาะเพลงที่บนคลาวด์ใหม่กว่า ไม่ดึงลายมือทุกเพลงทุกรอบ', async () => {
  const project = (id, updated, extra = {}) => ({
    id,
    title: id,
    key: null,
    capo: 0,
    notes_text: '',
    handwriting: { v: 1, width: 1000, rev: `rev-${id}-${updated}`, strokes: [] },
    deleted: false,
    created_at: iso(1000),
    updated_at: iso(updated),
    ...extra,
  })
  cloud.tables.projects = [project('same', 2000), project('newer', 4000)]
  await db.projects.bulkAdd([
    { id: 'same', title: 'same', capo: 0, notesText: '', handwriting: { v: 1, width: 1000, rev: 'rev-same-2000', strokes: [] }, deleted: false, createdAt: 1000, updatedAt: 2000, syncStatus: 'synced' },
    { id: 'newer', title: 'newer', capo: 0, notesText: '', handwriting: null, deleted: false, createdAt: 1000, updatedAt: 3000, syncStatus: 'synced' },
  ])

  await syncNow()
  assert.ok(cloud.calls.includes('select-in projects 1'), cloud.calls.join('\n'))
  assert.equal((await db.projects.get('newer')).handwriting.rev, 'rev-newer-4000')
})

test('ลบเพลงบนเครื่องหนึ่ง (ลบแบบซ่อน) อีกเครื่องก็เห็นว่าถูกลบ', async () => {
  await db.projects.add({ id: 'p1', title: 'เพลง', capo: 0, notesText: '', handwriting: null, deleted: false, createdAt: 1000, updatedAt: 1000, syncStatus: 'synced' })
  cloud.tables.projects = [
    { id: 'p1', title: 'เพลง', key: null, capo: 0, notes_text: '', handwriting: null, deleted: true, created_at: iso(1000), updated_at: iso(2000) },
  ]
  await syncNow()
  assert.equal((await db.projects.get('p1')).deleted, true)
})

test('ไม่มีเน็ต / ยังไม่ล็อกอิน: ไม่แตะคลาวด์เลย', async () => {
  await db.clips.add(localClip('c1'))
  cloud.session = null
  await syncNow()
  assert.deepEqual(cloud.calls, [])
  assert.equal((await db.clips.get('c1')).syncStatus, 'local')
})

test('แถวเสียแถวเดียวไม่ทำให้แถวอื่นและตารางถัดไปค้าง', async () => {
  await useCloud({ reject: (table, row) => table === 'project_ideas' && row.id === 'bad-link' })
  const base = { deleted: false, createdAt: 1000, updatedAt: 1000, syncStatus: 'local' }
  await db.projects.add({ id: 'p1', title: 'เพลง', capo: 0, notesText: '', handwriting: null, ...base })
  await db.projectIdeas.bulkAdd([
    { id: 'bad-link', projectId: 'p1', clipId: 'missing-clip', ...base },
    { id: 'good-link', projectId: 'p1', clipId: 'c1', ...base },
  ])
  await db.chordItems.add({ id: 'ch1', projectId: 'p1', position: 0, instrument: 'guitar', voicing: [-1, 0, 2, 2, 1, 0], notes: [45, 52, 57, 60, 64], chosenName: 'Am', capoOverride: null, ...base })

  await syncNow()
  assert.equal((await db.projectIdeas.get('good-link')).syncStatus, 'synced')
  assert.equal((await db.projectIdeas.get('bad-link')).syncStatus, 'local')
  assert.equal((await db.chordItems.get('ch1')).syncStatus, 'synced', 'ตารางถัดไปต้องยังซิงก์ได้')
})
