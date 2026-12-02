import './helpers/browserEnv.js'
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { db } from '../src/lib/db.js'
import { addPage, docPages, withPage } from '../src/lib/handwriting.js'
import { mergeHandwriting, mergeProject, projectBase } from '../src/lib/merge.js'
import { setSupabaseClientForTests } from '../src/lib/supabase.js'
import { cancelScheduledSync, syncNow } from '../src/lib/sync.js'
import { createFakeSupabase } from './helpers/fakeSupabase.js'

// แก้เพลงเดียวกันจากสองเครื่องพร้อมกัน (เช่น ไอแพดออฟไลน์) → รวมทีละช่อง ไม่ทิ้งของเครื่องไหน

const iso = (ms) => new Date(ms).toISOString()
const line = (y) => ({ c: '#fff', w: 3, p: [10, y, 0.5, 200, y, 0.5] })
const doc = (rev, strokes = [], extra = {}) => ({ v: 1, width: 1000, rev, strokes, texts: [], ...extra })

const song = (extra = {}) => ({
  id: 'p1',
  title: 'เพลง',
  key: 'Am',
  capo: 0,
  notesText: 'ท่อนแรก',
  handwriting: doc('base', [line(100)]),
  deleted: false,
  createdAt: 1000,
  updatedAt: 2000,
  ...extra,
})

// ---------------------------------------------------------------------------
// รวมทีละช่อง (ไม่ต้องมีคลาวด์)
// ---------------------------------------------------------------------------

test('คนละช่อง: เราแก้ลายมือ อีกเครื่องเปลี่ยนชื่อ → ได้ทั้งสองอย่าง', () => {
  const base = song()
  const local = { ...song({ handwriting: doc('mine', [line(100), line(200)]), updatedAt: 3000 }), syncedBase: projectBase(base) }
  const remote = song({ title: 'ชื่อใหม่', updatedAt: 2500 })
  const merged = mergeProject(local, remote)
  assert.equal(merged.title, 'ชื่อใหม่')
  assert.deepEqual(merged.handwriting.strokes, [line(100), line(200)])
})

test('ช่องเดียวกันแก้ทั้งคู่: ชื่อเอาที่แก้ทีหลัง, โน้ตต่อกันทั้งสองฉบับ', () => {
  const base = song()
  const local = { ...song({ title: 'ของเรา', notesText: 'ท่อนแรก\nฮุคของเรา', updatedAt: 2600 }), syncedBase: projectBase(base) }
  const remote = song({ title: 'ของเขา', notesText: 'ท่อนแรก\nฮุคของเขา', updatedAt: 2500 })
  const merged = mergeProject(local, remote)
  assert.equal(merged.title, 'ของเรา')
  assert.ok(merged.notesText.includes('ฮุคของเรา') && merged.notesText.includes('ฮุคของเขา'))
  assert.equal(merged.key, 'Am')
})

test('ลายมือหน้าเดียวกันแก้ทั้งคู่ → เก็บทั้งสองฉบับเป็นคนละหน้า', () => {
  const base = doc('base', [line(100)])
  const mine = doc('mine', [line(100), line(200)])
  const theirs = doc('theirs', [line(100), line(300)])
  const merged = mergeHandwriting(mine, theirs, projectBase({ handwriting: base }).handwriting)
  const pages = docPages(merged)
  assert.equal(pages.length, 2)
  assert.deepEqual(pages[0].strokes, theirs.strokes)
  assert.deepEqual(pages[1].strokes, mine.strokes)
  assert.notEqual(merged.rev, 'theirs', 'rev ใหม่ ตัวเขียนที่เปิดอยู่จะได้รู้ว่าต้องโหลดใหม่')
})

test('ลายมือคนละหน้า: เราแก้หน้า 2 อีกเครื่องแก้หน้า 1 → รวมเป็นเล่มเดียว ไม่มีหน้าซ้ำ', () => {
  const base = withPage(addPage(doc('base', [line(100)])), 1, { rev: 'base2', strokes: [line(500)], texts: [] })
  const baseInfo = projectBase({ handwriting: base }).handwriting
  const mine = withPage(base, 1, { rev: 'mine', strokes: [line(500), line(600)], texts: [] })
  const theirs = withPage(base, 0, { rev: 'theirs', strokes: [line(100), line(150)], texts: [] })
  const pages = docPages(mergeHandwriting(mine, theirs, baseInfo))
  assert.equal(pages.length, 2)
  assert.deepEqual(pages[0].strokes, [line(100), line(150)])
  assert.deepEqual(pages[1].strokes, [line(500), line(600)])
})

test('ไม่มีฐาน (ซิงก์ก่อนมีระบบนี้) ลายมือต่างกัน → เก็บทั้งคู่ ไม่ทิ้ง', () => {
  const merged = mergeHandwriting(doc('a', [line(1)]), doc('b', [line(2)]), null)
  assert.equal(docPages(merged).length, 2)
})

test('อีกเครื่องลบเพลง (ไปถังขยะ) ระหว่างเราแก้โน้ต → ลบตาม แต่โน้ตที่เราแก้ยังอยู่ในเพลง (กู้คืนได้)', () => {
  const local = { ...song({ notesText: 'แก้อยู่', updatedAt: 2400 }), syncedBase: projectBase(song()) }
  const merged = mergeProject(local, song({ deleted: true, updatedAt: 2500 }))
  assert.equal(merged.deleted, true)
  assert.equal(merged.notesText, 'แก้อยู่')
})

// ---------------------------------------------------------------------------
// ทั้งรอบซิงก์ (คลาวด์ปลอม)
// ---------------------------------------------------------------------------

const cloudSong = (extra = {}) => ({
  id: 'p1',
  title: 'เพลง',
  key: 'Am',
  capo: 0,
  notes_text: 'ท่อนแรก',
  handwriting: doc('base', [line(100)]),
  deleted: false,
  created_at: iso(1000),
  updated_at: iso(2000),
  ...extra,
})

let cloud
beforeEach(async () => {
  cancelScheduledSync()
  await db.delete()
  await db.open()
  localStorage.clear()
  cloud = createFakeSupabase()
  setSupabaseClientForTests(cloud)
})

async function syncedSong() {
  cloud.tables.projects = [cloudSong()]
  await syncNow()
  const local = await db.projects.get('p1')
  assert.equal(local.syncedBase.updatedAt, 2000, 'ซิงก์แล้วจำฐานไว้')
  return local
}

test('ซิงก์: ไอแพดเขียนเนื้อตอนออฟไลน์ มือถือเปลี่ยนชื่อ → ทั้งสองเครื่อง/คลาวด์ได้ทั้งคู่', async () => {
  await syncedSong()
  // ไอแพด (เครื่องนี้) เขียนเพิ่มตอนออฟไลน์
  await db.projects.update('p1', { handwriting: doc('ipad', [line(100), line(200)]), updatedAt: 2600, syncStatus: 'local' })
  // มือถือเปลี่ยนชื่อทีหลัง (คลาวด์ใหม่กว่า)
  cloud.tables.projects = [cloudSong({ title: 'ชื่อจากมือถือ', updated_at: iso(3000) })]

  await syncNow()
  const local = await db.projects.get('p1')
  assert.equal(local.title, 'ชื่อจากมือถือ')
  assert.deepEqual(local.handwriting.strokes, [line(100), line(200)], 'ลายมือที่เขียนตอนออฟไลน์ไม่หาย')
  assert.equal(local.syncStatus, 'synced', 'ฉบับรวมถูกส่งขึ้นไปแล้ว')
  const row = cloud.tables.projects[0]
  assert.equal(row.title, 'ชื่อจากมือถือ')
  assert.deepEqual(row.handwriting.strokes, [line(100), line(200)])
})

test('ซิงก์: เราแก้ (นาฬิกาเครื่องเราช้า) แต่คลาวด์ไม่ได้ถูกแก้ → ของเราไม่ถูกทับ', async () => {
  await syncedSong()
  // นาฬิกาเครื่องนี้ช้า: updatedAt ของการแก้ใหม่ ต่ำกว่าเวลาบนคลาวด์
  await db.projects.update('p1', { notesText: 'แก้ใหม่', updatedAt: 1500, syncStatus: 'local' })
  await syncNow()
  assert.equal((await db.projects.get('p1')).notesText, 'แก้ใหม่')
  assert.equal(cloud.tables.projects[0].notes_text, 'แก้ใหม่')
})

test('ซิงก์: เราแก้ทีหลัง แต่อีกเครื่องก็แก้ด้วย → ไม่ทับของอีกเครื่องทิ้ง', async () => {
  await syncedSong()
  cloud.tables.projects = [cloudSong({ key: 'C', updated_at: iso(2500) })]
  await db.projects.update('p1', { capo: 3, updatedAt: 2700, syncStatus: 'local' })
  await syncNow()
  const local = await db.projects.get('p1')
  assert.equal(local.key, 'C', 'คีย์ที่อีกเครื่องตั้งไม่หาย')
  assert.equal(local.capo, 3)
  assert.equal(cloud.tables.projects[0].key, 'C')
  assert.equal(cloud.tables.projects[0].capo, 3)
})

test('ซิงก์: ไม่มีอะไรชนกัน = เหมือนเดิม (คลาวด์ใหม่กว่า ในเครื่องไม่ได้แก้ → เอาของคลาวด์)', async () => {
  await syncedSong()
  cloud.tables.projects = [cloudSong({ title: 'ใหม่', handwriting: doc('new', []), updated_at: iso(3000) })]
  await syncNow()
  const local = await db.projects.get('p1')
  assert.equal(local.title, 'ใหม่')
  assert.equal(local.handwriting.rev, 'new')
  assert.equal(local.syncedBase.updatedAt, 3000)
})
