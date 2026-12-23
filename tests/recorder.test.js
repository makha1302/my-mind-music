import './helpers/browserEnv.js'
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { db } from '../src/lib/db.js'
import { startRecording } from '../src/lib/recorder.js'
import { cancelScheduledSync } from '../src/lib/sync.js'

// ระบบอัด: ไมค์/MediaRecorder ปลอม ทดสอบว่าเสียงไม่หาย ปุ่มอัดไม่ค้าง และไฟไมค์ดับเสมอ

let stoppedTracks = 0
let recorder = null

class FakeRecorder {
  static isTypeSupported = () => true
  constructor(stream, options) {
    this.mimeType = options?.mimeType ?? 'audio/webm'
    this.state = 'inactive'
    recorder = this
  }
  start() {
    this.state = 'recording'
  }
  stop() {
    this.state = 'inactive'
    setTimeout(() => this.onstop(), 0)
  }
  emit(text) {
    this.ondataavailable({ data: new Blob([text]) })
  }
}

globalThis.MediaRecorder = FakeRecorder
Object.defineProperty(globalThis.navigator, 'mediaDevices', {
  configurable: true,
  value: {
    getUserMedia: async () => ({ getTracks: () => [{ stop: () => stoppedTracks++ }] }),
  },
})

beforeEach(async () => {
  cancelScheduledSync()
  await db.delete()
  await db.open()
  stoppedTracks = 0
})

function record(options = {}) {
  let stopArgs = null
  return startRecording({ ...options, onStop: (...args) => (stopArgs = args) }).then((control) => ({
    control,
    stopArgs: () => stopArgs,
  }))
}

test('อัดปกติ: ชิ้นเสียงต่อกันเป็นไฟล์เดียว คลิปเสร็จ ไฟไมค์ดับ', async () => {
  const { control, stopArgs } = await record()
  recorder.emit('aa')
  recorder.emit('bbb')
  await control.stop()
  cancelScheduledSync()
  const clip = await db.clips.get(control.id)
  assert.equal(clip.status, 'done')
  assert.equal((await db.audio.get(control.id)).blob.size, 5)
  assert.equal(await db.chunks.count(), 0)
  assert.equal(stoppedTracks, 1)
  assert.deepEqual(stopArgs(), [undefined], 'ไม่มีปัญหา = onStop ไม่มี error')
})

test('ที่เก็บเต็มกลางทาง: ชิ้นที่เก็บได้ยังเป็นคลิป ปุ่มอัดไม่ค้าง และบอกว่ามีปัญหา', async () => {
  const originalAdd = db.chunks.add.bind(db.chunks)
  let calls = 0
  db.chunks.add = (chunk) => {
    calls++
    if (calls === 2) return Promise.reject(Object.assign(new Error('full'), { name: 'QuotaExceededError' }))
    return originalAdd(chunk)
  }
  try {
    const { control, stopArgs } = await record()
    recorder.emit('aa')
    recorder.emit('bbb')
    recorder.emit('c')
    await control.stop()
    cancelScheduledSync()
    assert.equal(stopArgs()[0]?.name, 'QuotaExceededError')
    const clip = await db.clips.get(control.id)
    assert.equal(clip.status, 'done')
    assert.equal((await db.audio.get(control.id)).blob.size, 3, 'ชิ้นแรกกับชิ้นที่สามยังอยู่')
    assert.equal(stoppedTracks, 1)
  } finally {
    delete db.chunks.add
  }
})

test('เริ่มอัดไม่สำเร็จ (สร้างแถวคลิปไม่ได้) → ปิดไมค์ ไม่ให้ไฟไมค์ค้าง', async () => {
  const originalAdd = db.clips.add.bind(db.clips)
  db.clips.add = () => Promise.reject(new Error('disk'))
  try {
    await assert.rejects(record(), /disk/)
    assert.equal(stoppedTracks, 1)
  } finally {
    db.clips.add = originalAdd
    delete db.clips.add
  }
})

test('อัดเสียงร้องในเพลง: เก็บในตาราง vocals ไม่ปนห้องไอเดีย', async () => {
  const { control } = await record({ kind: 'vocal', projectId: 'p1' })
  recorder.emit('la')
  await control.stop()
  cancelScheduledSync()
  const vocal = await db.vocals.get(control.id)
  assert.equal(vocal.projectId, 'p1')
  assert.equal(vocal.status, 'done')
  assert.equal(await db.clips.count(), 0)
})

test('ออกจากหน้าระหว่างรอกดอนุญาตไมค์ → ปิดไมค์ ไม่มีคลิปเปล่า', async () => {
  const { control } = await record({ cancelled: () => true })
  assert.equal(control, null)
  assert.equal(stoppedTracks, 1)
  assert.equal(await db.clips.count(), 0)
})
