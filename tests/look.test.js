import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { db } from '../src/lib/db.js'
import { formatDay } from '../src/lib/format.js'
import { deleteClip, getFoldersWithCounts } from '../src/lib/ideas.js'
import { keyColor, keyHue, shortKey } from '../src/lib/music/keyColor.js'
import { computePeaks } from '../src/lib/peaks.js'

test('สีคีย์: คีย์คู่ขนานสีเดียวกัน คีย์ติดกันในวง circle of fifths ห่างกัน 30°', () => {
  assert.equal(keyHue('A minor'), keyHue('C major'))
  const apart = (a, b) => Math.min((keyHue(a) - keyHue(b) + 360) % 360, (keyHue(b) - keyHue(a) + 360) % 360)
  assert.equal(apart('C major', 'G major'), 30)
  assert.equal(apart('C major', 'F major'), 30)
  assert.equal(apart('C major', 'F# major'), 180)
  // 12 คีย์ได้ 12 สีไม่ซ้ำ
  const names = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
  assert.equal(new Set(names.map((name) => keyHue(`${name} major`))).size, 12)
})

test('สีคีย์: ยังไม่รู้คีย์ / อ่านไม่ออก = ไม่มีสี ไม่พัง', () => {
  assert.equal(keyColor(null), undefined)
  assert.equal(keyColor('???'), undefined)
  assert.equal(shortKey(null), '')
  assert.equal(shortKey('A minor'), 'Am')
  assert.equal(shortKey('C# major'), 'C#')
})

test('คลื่นเสียง: แท่งที่ดังสุด = 100 ช่วงเงียบ = 0', () => {
  const samples = new Float32Array(1000).map((_, i) => (i < 500 ? 0 : 0.2))
  const peaks = computePeaks(samples, 10)
  assert.deepEqual(peaks, [0, 0, 0, 0, 0, 100, 100, 100, 100, 100])
})

test('คลื่นเสียง: เงียบทั้งคลิป / ว่าง / สั้นกว่าจำนวนแท่ง ไม่ได้ค่าเพี้ยน', () => {
  assert.deepEqual(computePeaks(new Float32Array(100), 4), [0, 0, 0, 0])
  assert.deepEqual(computePeaks(new Float32Array(0), 4), [0, 0, 0, 0])
  assert.ok(computePeaks(new Float32Array(3).fill(0.5), 8).every((peak) => peak >= 0 && peak <= 100))
})

test('วันที่แบบอ่านง่าย นับตามวันในปฏิทิน ไม่ใช่ 24 ชั่วโมง', () => {
  const now = new Date(2026, 11, 24, 0, 30).getTime()
  assert.equal(formatDay(new Date(2026, 11, 24, 0, 5).getTime(), now), 'วันนี้')
  assert.equal(formatDay(new Date(2026, 11, 23, 23, 50).getTime(), now), 'เมื่อวาน')
  assert.equal(formatDay(new Date(2026, 11, 20, 12, 0).getTime(), now), '4 วันก่อน')
  // เวลาของอีกเครื่องเร็วกว่าเรานิดหน่อย ไม่ขึ้นเลขติดลบ
  assert.equal(formatDay(now + 60_000, now), 'วันนี้')
})

test('โฟลเดอร์บอกคลิปข้างใน (เก่า → ใหม่) และลบคลิปแล้วคลื่นที่เก็บไว้หายด้วย', async () => {
  await db.folders.put({ id: 'f1', name: 'โฟลเดอร์', createdAt: 1, updatedAt: 1, syncStatus: 'local' })
  const clip = (id, createdAt, key) => ({ id, name: id, folderId: 'f1', status: 'done', duration: 3, key, createdAt, updatedAt: 1, syncStatus: 'local' })
  await db.clips.bulkPut([clip('new', 20, 'G major'), clip('old', 10, null)])
  await db.peaks.put({ clipId: 'old', values: [1, 2] })

  const [folder] = await getFoldersWithCounts()
  assert.equal(folder.clipCount, 2)
  assert.deepEqual(folder.clips.map((c) => c.id), ['old', 'new'])
  assert.equal(folder.clips[1].key, 'G major')

  await deleteClip('old')
  assert.equal(await db.peaks.get('old'), undefined)
})
