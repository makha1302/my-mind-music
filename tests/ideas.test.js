import './helpers/browserEnv.js'
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { db } from '../src/lib/db.js'
import { checkForgottenBasket, rememberLeftApp } from '../src/lib/forgottenBasket.js'
import {
  currentSessionId,
  deleteFolder,
  fileBasket,
  getBasketClips,
  getFolderClips,
  getOtherDeviceBasketClips,
} from '../src/lib/ideas.js'
import { cancelScheduledSync } from '../src/lib/sync.js'

// เทสกติกาห้องไอเดีย: ตะกร้าแยกตามเครื่อง, หมดไอเดีย, ลืมกด (30 นาที), คลิปหลงทาง

const clip = (id, extra = {}) => ({
  id,
  folderId: null,
  name: id,
  mimeType: 'audio/mp4',
  duration: 3,
  status: 'done',
  createdAt: Date.now() - 60 * 60 * 1000,
  updatedAt: Date.now() - 60 * 60 * 1000,
  syncStatus: 'synced',
  ...extra,
})

beforeEach(async () => {
  cancelScheduledSync()
  await db.delete()
  await db.open()
  localStorage.clear()
})

test('ตะกร้าแยกตามเครื่อง: คลิปของเครื่องอื่นอยู่ในหัวข้อ "จากเครื่องอื่น" ไม่ปนตะกร้าเรา', async () => {
  const mine = currentSessionId()
  await db.clips.bulkAdd([clip('mine', { sessionId: mine }), clip('other', { sessionId: 'android-session' })])
  assert.deepEqual((await getBasketClips()).map((c) => c.id), ['mine'])
  assert.deepEqual((await getOtherDeviceBasketClips()).map((c) => c.id), ['other'])
})

test('หมดไอเดีย ย้ายเฉพาะตะกร้าเครื่องนี้ และเริ่มตะกร้าใหม่', async () => {
  const mine = currentSessionId()
  await db.clips.bulkAdd([clip('mine', { sessionId: mine }), clip('other', { sessionId: 'android-session' })])
  await fileBasket({ newFolderName: 'ทดสอบ' })
  cancelScheduledSync()
  const folder = await db.folders.toCollection().first()
  assert.deepEqual((await getFolderClips(folder.id)).map((c) => c.id), ['mine'])
  assert.equal((await db.clips.get('other')).folderId, null)
  assert.notEqual(currentSessionId(), mine, 'อัดครั้งถัดไปต้องเป็นตะกร้าใหม่')
})

test('ลืมกดหมดไอเดีย: ออกไปเกิน 30 นาทีย้ายเฉพาะของเครื่องนี้ ไม่แตะตะกร้าเครื่องอื่น', async () => {
  const mine = currentSessionId()
  await db.clips.bulkAdd([clip('mine', { sessionId: mine }), clip('other', { sessionId: 'android-session' })])
  localStorage.setItem('leftAppAt', String(Date.now() - 31 * 60 * 1000))
  const name = await checkForgottenBasket()
  cancelScheduledSync()
  assert.equal(name, 'ลืมกดหมดไอเดีย 01')
  assert.notEqual((await db.clips.get('mine')).folderId, null)
  assert.equal((await db.clips.get('other')).folderId, null)
})

test('ลืมกดหมดไอเดีย: ออกไปแป๊บเดียว ไม่ย้าย', async () => {
  const mine = currentSessionId()
  await db.clips.add(clip('mine', { sessionId: mine, createdAt: Date.now(), updatedAt: Date.now() }))
  rememberLeftApp()
  assert.equal(await checkForgottenBasket(), null)
})

test('คลิปหลงทาง (โฟลเดอร์ถูกลบไปแล้ว) ยังโผล่ในหัวข้อ "จากเครื่องอื่น" ไม่หายไปเฉยๆ', async () => {
  await db.clips.add(clip('lost', { sessionId: 'x', folderId: 'deleted-folder' }))
  assert.deepEqual((await getOtherDeviceBasketClips()).map((c) => c.id), ['lost'])
})

test('ลบโฟลเดอร์ = ลบคลิปข้างในด้วย และจดคิวลบบนคลาวด์ครบ', async () => {
  await db.folders.add({ id: 'f1', name: 'f1', isAuto: false, createdAt: 1, updatedAt: 1, syncStatus: 'synced' })
  await db.clips.bulkAdd([clip('a', { sessionId: 'x', folderId: 'f1' }), clip('b', { sessionId: 'x', folderId: 'f1' })])
  await deleteFolder('f1')
  cancelScheduledSync()
  assert.equal(await db.clips.count(), 0)
  assert.equal(await db.folders.count(), 0)
  assert.deepEqual((await db.deletions.toArray()).map((d) => d.id).sort(), ['a', 'b', 'f1'])
})

test('เครื่องหมาย ? ของผลวิเคราะห์: ติดตอนไม่แน่ใจ หายเมื่อผู้ใช้ตั้งค่าเอง', async () => {
  const { setClipTempoKey } = await import('../src/lib/ideas.js')
  await db.clips.add(clip('c', { sessionId: 'x' }))
  await setClipTempoKey('c', { bpm: 128, key: 'A minor', bpmUnsure: true, keyUnsure: true })
  cancelScheduledSync()
  let row = await db.clips.get('c')
  assert.deepEqual([row.bpmUnsure, row.keyUnsure], [true, true])
  await setClipTempoKey('c', { bpm: 64 })
  cancelScheduledSync()
  row = await db.clips.get('c')
  assert.deepEqual([row.bpm, row.bpmUnsure, row.keyUnsure], [64, false, true])
})

test('คอร์ดที่ข้อมูลเสีย (ท่าจับไม่ครบ) ถูกข้าม หน้าคอร์ดไม่พัง', async () => {
  const { getChords } = await import('../src/lib/projects.js')
  const base = { projectId: 'p', instrument: 'guitar', notes: [], chosenName: null, capoOverride: null, deleted: false, createdAt: 1, updatedAt: 1, syncStatus: 'synced' }
  await db.chordItems.bulkAdd([
    { ...base, id: 'ok', position: 0, voicing: [-1, 0, 2, 2, 1, 0] },
    { ...base, id: 'null', position: 1, voicing: null },
    { ...base, id: 'short', position: 2, voicing: [0, 2] },
    { ...base, id: 'nan', position: 3, voicing: [0, 2, 2, NaN, 0, 0] },
  ])
  assert.deepEqual((await getChords('p')).map((c) => c.id), ['ok'])
})
