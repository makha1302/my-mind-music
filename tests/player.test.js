import './helpers/browserEnv.js'
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'

// ตัวเล่นเสียงของรายการ: สิ่งที่เคยพลาดคือเสียงดังขึ้นมาเอง/ดังต่อโดยไม่มีปุ่มให้หยุด
class FakeAudio extends EventTarget {
  paused = true
  currentTime = 0
  src = ''
  async play() {
    this.paused = false
  }
  pause() {
    this.paused = true
  }
}

let audio
globalThis.Audio = class extends FakeAudio {
  constructor() {
    super()
    audio = this
  }
}
if (typeof globalThis.window === 'undefined') {
  globalThis.window = {}
  const bus = new EventTarget()
  for (const name of ['addEventListener', 'removeEventListener', 'dispatchEvent']) window[name] = bus[name].bind(bus)
}
const { createPlayer } = await import('../src/lib/player.js')
const { announcePlay } = await import('../src/lib/playback.js')

const a = { id: 'a' }
const b = { id: 'b' }
const blob = () => new Blob(['x'])
// ไฟล์ที่โหลดเสร็จเมื่อเราสั่ง
let finish
const load = (item) => (item.slow ? new Promise((resolve) => (finish = () => resolve(blob()))) : Promise.resolve(blob()))
let player, detach

beforeEach(() => {
  detach?.()
  player = createPlayer(load)
  detach = player.attach()
})

test('กดเล่น กดซ้ำ = หยุด', async () => {
  await player.toggle(a)
  assert.equal(player.getState().playingId, 'a')
  assert.equal(audio.paused, false)
  await player.toggle(a)
  assert.equal(player.getState().playingId, null)
  assert.equal(audio.paused, true)
})

test('รอโหลด a อยู่แล้วกด b → a โหลดเสร็จทีหลังไม่แย่งเล่น', async () => {
  const waiting = player.toggle({ id: 'a', slow: true })
  await player.toggle(b)
  finish()
  await waiting
  assert.equal(player.getState().playingId, 'b')
})

test('ออกจากหน้าระหว่างรอโหลด → ไม่ดังขึ้นมาเอง', async () => {
  const waiting = player.toggle({ id: 'a', slow: true })
  detach()
  finish()
  await waiting
  assert.equal(audio.paused, true)
  assert.equal(player.getState().playingId, null)
})

test('ลบอันที่กำลังเล่น → เสียงหยุด / ลบอันอื่น → เล่นต่อ', async () => {
  await player.toggle(a)
  player.keepOnly([a])
  assert.equal(audio.paused, false)
  player.keepOnly([b])
  assert.equal(audio.paused, true)
  assert.equal(player.getState().playingId, null)
})

test('ตัวเล่นอื่นเริ่มเล่น หรือเริ่มอัดคลิปใหม่ → หยุด', async () => {
  await player.toggle(a)
  announcePlay(null)
  assert.equal(audio.paused, true)
  assert.equal(player.getState().playingId, null)
})

test('โหลดไม่ได้ → บอกใต้แถวนั้น', async () => {
  const broken = createPlayer(() => Promise.reject(new Error('ต้องต่อเน็ตก่อน')))
  await broken.toggle(a)
  assert.deepEqual(broken.getState().notice, { id: 'a', text: 'ต้องต่อเน็ตก่อน' })
  assert.equal(broken.getState().loadingId, null)
})
