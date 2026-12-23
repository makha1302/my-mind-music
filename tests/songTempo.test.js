import './helpers/browserEnv.js'
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { db } from '../src/lib/db.js'
import { mergeProject, projectBase } from '../src/lib/merge.js'
import { createProject, songAsText, updateProject } from '../src/lib/projects.js'
import { setSupabaseClientForTests } from '../src/lib/supabase.js'
import { cancelScheduledSync, syncNow } from '../src/lib/sync.js'
import { createFakeSupabase } from './helpers/fakeSupabase.js'

// BPM ของเพลง = ช่องที่เพิ่มทีหลัง คลาวด์อาจยังไม่มี (ยังไม่รัน 0003) เพลงต้องซิงก์ได้ และ BPM ต้องไม่หาย

const iso = (ms) => new Date(ms).toISOString()
let cloud
function useCloud(options) {
  cloud = createFakeSupabase(options)
  setSupabaseClientForTests(cloud)
}

beforeEach(async () => {
  cancelScheduledSync()
  await db.delete()
  await db.open()
  localStorage.clear()
  useCloud()
})

test('BPM ขึ้นคลาวด์และอยู่ในเพลงที่คัดลอกเป็นข้อความ', async () => {
  const { id } = await createProject('เพลงเร็ว')
  await updateProject(id, { bpm: 128 })
  cancelScheduledSync()
  await syncNow()
  assert.equal(cloud.tables.projects[0].bpm, 128)
  assert.match(await songAsText(id), /BPM: 128/)
})

test('คลาวด์ยังไม่มีช่อง BPM: เพลงซิงก์ได้ พอเพิ่มช่องแล้ว BPM ขึ้นเอง', async () => {
  useCloud({ noColumns: { projects: 'bpm' } })
  const { id } = await createProject('เพลง')
  await updateProject(id, { bpm: 90 })
  cancelScheduledSync()
  await syncNow()
  assert.equal((await db.projects.get(id)).syncStatus, 'synced')
  assert.equal(cloud.tables.projects[0].title, 'เพลง')
  assert.ok(!('bpm' in cloud.tables.projects[0]))
  assert.equal((await db.projects.get(id)).bpm, 90)

  // รัน 0003 แล้ว: แถวเก่าได้ช่องใหม่เป็น null
  delete cloud.noColumns.projects
  cloud.tables.projects[0].bpm = null
  await syncNow()
  assert.equal(cloud.tables.projects[0].bpm, 90)
  const calls = cloud.calls.filter((call) => call.startsWith('upsert projects')).length
  await syncNow()
  assert.equal(cloud.calls.filter((call) => call.startsWith('upsert projects')).length, calls, 'ส่งครั้งเดียว ไม่วนส่งซ้ำ')
})

test('ตั้ง BPM ตอนยังไม่มีช่อง แล้วอีกเครื่องแก้ชื่อเพลงหลังเพิ่มช่อง → ได้ทั้งคู่', async () => {
  useCloud({ noColumns: { projects: 'bpm' } })
  const { id } = await createProject('ชื่อเก่า')
  await updateProject(id, { bpm: 90 })
  cancelScheduledSync()
  await syncNow()

  delete cloud.noColumns.projects
  Object.assign(cloud.tables.projects[0], { bpm: null, title: 'ชื่อใหม่', updated_at: iso(Date.now() + 5000) })
  await syncNow()
  const local = await db.projects.get(id)
  assert.equal(local.title, 'ชื่อใหม่')
  assert.equal(local.bpm, 90)
  assert.equal(cloud.tables.projects[0].bpm, 90)
})

test('คลาวด์ยังไม่มีช่อง BPM แล้วอีกเครื่องแก้ชื่อ → BPM ในเครื่องไม่ถูกล้าง', async () => {
  useCloud({ noColumns: { projects: 'bpm' } })
  const { id } = await createProject('ชื่อเก่า')
  await updateProject(id, { bpm: 90 })
  cancelScheduledSync()
  await syncNow()
  Object.assign(cloud.tables.projects[0], { title: 'ชื่อใหม่', updated_at: iso(Date.now() + 5000) })
  await syncNow()
  const local = await db.projects.get(id)
  assert.equal(local.title, 'ชื่อใหม่')
  assert.equal(local.bpm, 90)
})

test('รวมสองเครื่อง: เราตั้ง BPM อีกเครื่องเปลี่ยนคีย์ → ได้ทั้งคู่ แม้ฐานเก่ายังไม่มีช่อง BPM', () => {
  const song = { id: 'p', title: 'ก', key: 'C major', capo: 0, notesText: '', handwriting: null, deleted: false, updatedAt: 1000 }
  const { bpm: _bpm, ...oldBase } = projectBase(song)
  const merged = mergeProject({ ...song, bpm: 120, updatedAt: 2000, syncedBase: oldBase }, { ...song, bpm: null, key: 'G major', updatedAt: 3000 })
  assert.equal(merged.bpm, 120)
  assert.equal(merged.key, 'G major')
})
