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

test('ข้อความที่พิมพ์: นั่งบนเส้นบรรทัด, แตะโดนกล่องข้อความ, ข้อความว่าง/พิกัดเสียถูกข้าม', async () => {
  const { snapTextTop, textHit, TEXT_SIZE, normalizeDoc: normalize } = await import('../src/lib/handwriting.js')
  // แตะที่ y = 100 → บรรทัดที่ 2 (เส้นที่ 144) → ตัวหนังสือ (สูง TEXT_SIZE) อยู่เหนือเส้นนั้น
  const top = snapTextTop(100)
  assert.equal(top, 2 * LINE_GAP - TEXT_SIZE - 10)
  const text = { id: 't', x: 50, y: top, s: TEXT_SIZE, c: '#fff', v: 'ท่อนฮุก\nบรรทัดสอง' }
  assert.equal(textHit(text, 60, top + 10), true)
  assert.equal(textHit(text, 60, top + LINE_GAP + 10), true, 'บรรทัดที่สองก็แตะได้')
  assert.equal(textHit(text, 900, top + 10), false)
  // ความสูงหน้าคิดรวมข้อความด้วย
  assert.ok(pageHeight([], [{ ...text, y: 5000 }]) > 5000)
  const doc = normalize({ v: 1, width: 1000, strokes: [], texts: [text, { ...text, id: 'x', v: '' }, { ...text, id: 'y', x: NaN }] })
  assert.deepEqual(doc.texts.map((t) => t.id), ['t'])
  assert.deepEqual(normalize({ v: 1, width: 1000, strokes: [] }).texts, [], 'เอกสารเก่าที่ไม่มี texts ได้อาร์เรย์ว่าง')
})

test('ยางลบโดนเส้นที่จุดห่างกัน แม้ไม่ได้ผ่านจุดไหนเลย', () => {
  const stroke = { p: [0, 100, 0.5, 200, 100, 0.5] }
  assert.equal(strokeHit(stroke, 100, 105, 14), true)
})

test('ยางลบบางส่วน: ตัดกลางเส้น เหลือสองท่อน ไม่โดน = null, ลบปลาย = เหลือท่อนเดียว', async () => {
  const { eraseStrokePart } = await import('../src/lib/handwriting.js')
  const stroke = { c: '#fff', w: 3, p: [0, 100, 0.5, 200, 100, 0.7] }
  assert.equal(eraseStrokePart(stroke, 100, 300, 14), null)
  const middle = eraseStrokePart(stroke, 100, 100, 14)
  assert.equal(middle.length, 2)
  for (const piece of middle) {
    assert.equal(piece.c, '#fff')
    for (let i = 0; i < piece.p.length; i += 3) {
      assert.ok(Math.abs(piece.p[i] - 100) > 14, 'ไม่มีจุดเหลือในวงยางลบ')
      assert.ok(Number.isFinite(piece.p[i + 2]))
    }
  }
  assert.equal(middle[0].p[0], 0)
  assert.equal(middle[1].p.at(-3), 200)
  const end = eraseStrokePart(stroke, 200, 100, 14)
  assert.equal(end.length, 1)
  assert.equal(end[0].p[0], 0)
  assert.deepEqual(eraseStrokePart({ c: '#fff', w: 3, p: [5, 5, 0.5] }, 5, 5, 14), [])
})

test('ย้ายข้อความ: เกาะเส้นบรรทัด ไม่หลุดขอบกระดาษ เนื้อหาเดิมครบ', async () => {
  const { LINE_GAP, moveText, PAGE_WIDTH, snapTextTop } = await import('../src/lib/handwriting.js')
  const text = { id: 't', x: 100, y: snapTextTop(LINE_GAP * 2), s: 40, c: '#fff', v: 'ฮุก' }
  assert.deepEqual(moveText(text, 100, text.y), text, 'วางที่เดิม = ไม่เปลี่ยน')
  assert.deepEqual(moveText(text, 250.4, text.y + LINE_GAP * 0.7), { ...text, x: 250, y: text.y + LINE_GAP })
  const corner = moveText(text, -500, -500)
  assert.equal(corner.x, 0)
  assert.equal(corner.y, snapTextTop(1), 'บนสุด = บรรทัดแรก')
  assert.ok(moveText(text, 99999, text.y).x < PAGE_WIDTH)
})
