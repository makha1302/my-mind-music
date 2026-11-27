import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addPoint, LINE_GAP, MIN_HEIGHT, normalizeDoc, pageHeight, strokeHit } from '../src/lib/handwriting.js'

test('จุดเสีย (NaN/Infinity) ไม่หลุดเข้าเอกสาร', () => {
  const stroke = { c: '#fff', w: 3, p: [] }
  addPoint(stroke, NaN, 10, 0.5)
  addPoint(stroke, Infinity, 10, 0.5)
  addPoint(stroke, 10.123, 20.987, NaN)
  assert.deepEqual(stroke.p, [10.1, 21, 0.5])
})

test('เอกสารเสีย/ว่าง → หน้าเปล่า, เส้นที่พิกัดเสียถูกข้าม เส้นอื่นยังอยู่', () => {
  assert.deepEqual(normalizeDoc(null).strokes, [])
  assert.deepEqual(normalizeDoc({ v: 2 }).strokes, [])
  const good = { c: '#fff', w: 3, p: [1, 2, 0.5] }
  const broken = { c: '#fff', w: 3, p: [null, null, 0.5] }
  const doc = normalizeDoc({ v: 1, width: 1000, rev: 'x', strokes: [good, broken, { c: '#fff', w: 3, p: [] }] })
  assert.deepEqual(doc.strokes, [good])
})

test('ความสูงกระดาษยาวตามลายมือ และไม่ต่ำกว่าค่าต่ำสุด', () => {
  assert.equal(pageHeight([]), MIN_HEIGHT)
  const deep = { p: [10, 3000, 0.5] }
  const height = pageHeight([deep])
  assert.ok(height > 3000 + 500)
  assert.equal(height % LINE_GAP, 0)
})

test('ยางลบโดนเส้นเมื่ออยู่ในรัศมี', () => {
  const stroke = { p: [100, 100, 0.5, 110, 100, 0.5] }
  assert.equal(strokeHit(stroke, 105, 110, 14), true)
  assert.equal(strokeHit(stroke, 105, 130, 14), false)
})

test('ไฮไลต์ถูกวาดก่อน (อยู่ใต้ตัวหนังสือ) ไม่ว่าจะเขียนลำดับไหน', async () => {
  const { drawStrokes } = await import('../src/lib/handwriting.js')
  const order = []
  let current = null
  // canvas ปลอม: จดว่าเส้นสีไหนถูก stroke() ก่อน
  const ctx = new Proxy(
    {},
    {
      get: (target, prop) => {
        if (prop === 'stroke') return () => order.push(current)
        if (prop in target) return target[prop]
        return () => {}
      },
      set: (target, prop, value) => {
        if (prop === 'strokeStyle') current = value
        target[prop] = value
        return true
      },
    },
  )
  const ink = { c: 'ink', w: 3, p: [0, 0, 0.5, 10, 0, 0.5] }
  const highlight = { c: 'hl', w: 22, h: 1, p: [0, 0, 0.5, 10, 0, 0.5] }
  drawStrokes(ctx, [ink, highlight], 1)
  assert.deepEqual([...new Set(order)], ['hl', 'ink'])
})
