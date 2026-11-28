import './helpers/browserEnv.js'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  addPage,
  docPages,
  imagePages,
  movePage,
  normalizeDoc,
  pageCount,
  pageDoc,
  removePage,
  withPage,
  withPageId,
} from '../src/lib/handwriting.js'

// ลายมือหลายหน้า: หน้า 1 อยู่ที่ strokes/texts เหมือนเดิม หน้าถัดไปอยู่ใน more

const line = (y) => ({ c: '#fff', w: 3, p: [10, y, 0.5, 200, y, 0.5] })
const text = (id, y, v) => ({ id, x: 10, y, s: 40, c: '#fff', v })
const oldDoc = { v: 1, width: 1000, rev: 'r0', strokes: [line(100)], texts: [text('t1', 50, 'ท่อนแรก')] }

test('เอกสารเก่า (หน้าเดียว) เปิดได้เหมือนเดิม = 1 หน้า', () => {
  assert.equal(pageCount(oldDoc), 1)
  assert.deepEqual(pageDoc(oldDoc, 0).strokes, oldDoc.strokes)
  assert.equal(normalizeDoc(oldDoc), oldDoc, 'เอกสารที่ดีอยู่แล้วไม่ต้องก๊อปใหม่')
})

test('เพิ่มหน้า เขียนหน้า 2 แล้วหน้า 1 ไม่เปลี่ยน, rev ตามที่เซฟล่าสุด', () => {
  let doc = addPage(oldDoc)
  assert.equal(pageCount(doc), 2)
  doc = withPage(doc, 1, { rev: 'r2', strokes: [line(300)], texts: [] })
  assert.equal(doc.rev, 'r2')
  assert.deepEqual(docPages(doc)[0].strokes, oldDoc.strokes)
  assert.deepEqual(docPages(doc)[1].strokes, [line(300)])
  assert.equal(pageDoc(doc, 1).rev, 'r2', 'ตัวเขียนรู้ว่าเป็นของที่ตัวเองเพิ่งเซฟ')
})

test('แอปเวอร์ชันเก่าแก้หน้า 1 (ก๊อปทั้งเอกสารแล้วแก้ strokes) → หน้า 2 ยังอยู่', () => {
  const doc = withPage(addPage(oldDoc), 1, { rev: 'r2', strokes: [line(300)], texts: [] })
  const editedByOldApp = { ...normalizeDoc(doc), strokes: [], rev: 'old' }
  assert.equal(pageCount(editedByOldApp), 2)
  assert.deepEqual(docPages(editedByOldApp)[1].strokes, [line(300)])
})

test('ลบหน้า: หน้าที่เหลือเลื่อนขึ้น ลบหน้า 1 ได้ เหลือหน้าเดียวลบไม่ได้', () => {
  let doc = withPage(addPage(addPage(oldDoc)), 2, { rev: 'r3', strokes: [line(500)], texts: [] })
  const [, second, third] = docPages(doc)
  doc = removePage(doc, 0)
  assert.equal(pageCount(doc), 2)
  assert.equal(docPages(doc)[0].id, second.id, 'หน้า 2 ขึ้นมาเป็นหน้า 1 และยังเป็นหน้าเดิม (id เดิม)')
  assert.equal(docPages(doc)[1].id, third.id)
  assert.deepEqual(docPages(doc)[1].strokes, [line(500)])
  doc = removePage(doc, 1)
  assert.equal(pageCount(doc), 1)
  assert.equal(doc.more, undefined)
  assert.equal(pageCount(removePage(doc, 0)), 1)
})

test('เซฟค้างของหน้าที่เพิ่งถูกลบ ไม่ไปทับหน้าที่เลื่อนขึ้นมาแทน', () => {
  let doc = addPage(oldDoc)
  const second = docPages(doc)[1]
  doc = removePage(doc, 1)
  assert.equal(withPageId(doc, second.id, { rev: 'x', strokes: [line(999)], texts: [] }), null)
  const first = docPages(doc)[0]
  assert.deepEqual(docPages(withPageId(doc, first.id, { rev: 'y', strokes: [], texts: [] }))[0].strokes, [])
})

test('หน้าที่ข้อมูลเสียถูกกรอง ไม่ทำให้ทั้งเล่มพัง', () => {
  const doc = { ...oldDoc, more: [null, { id: 'a', strokes: [{ p: [NaN, 1, 1] }, line(10)], texts: 'oops' }] }
  const pages = docPages(doc)
  assert.equal(pages.length, 2)
  assert.deepEqual(pages[1].strokes, [line(10)])
  assert.deepEqual(pages[1].texts, [])
})

test('ย้ายหน้า: ลำดับเปลี่ยน id เดิม เซฟค้างของหน้าที่ย้ายยังลงหน้าเดิม', () => {
  let doc = withPage(addPage(addPage(oldDoc)), 2, { rev: 'r3', strokes: [line(500)], texts: [] })
  const [first, second, third] = docPages(doc)
  doc = movePage(doc, 2, 0)
  assert.deepEqual(docPages(doc).map((page) => page.id), [third.id, first.id, second.id])
  assert.deepEqual(docPages(doc)[0].strokes, [line(500)], 'หน้าแรกของเล่มเป็นของที่ย้ายขึ้นมา (แอปเวอร์ชันเก่าเห็นหน้านี้)')
  assert.deepEqual(docPages(doc)[1].texts, oldDoc.texts)
  // ตัวเขียนของหน้า 1 เดิม (id first) เซฟตามมาทีหลัง → ไปลงหน้า 2 ที่มันย้ายไป
  doc = withPageId(doc, first.id, { rev: 'late', strokes: [line(700)], texts: [] })
  assert.deepEqual(docPages(doc)[1].strokes, [line(700)])
  assert.deepEqual(docPages(doc)[0].strokes, [line(500)])
  // ย้ายกลับ = เหมือนเดิม, ย้ายเกินขอบ = ไม่เปลี่ยน
  doc = movePage(doc, 0, 2)
  assert.deepEqual(docPages(doc).map((page) => page.id), [first.id, second.id, third.id])
  assert.equal(doc.pageId, undefined)
  assert.equal(pageCount(movePage(doc, 0, 5)), 3)
})

test('รูปหน้าเนื้อเพลง: เอาทุกหน้าที่มีของ ข้ามหน้าว่าง', () => {
  const doc = withPage(addPage(addPage(oldDoc)), 2, { rev: 'r', strokes: [line(400)], texts: [] })
  assert.equal(imagePages(doc).length, 2)
  assert.equal(imagePages({ v: 1, width: 1000, strokes: [], texts: [] }).length, 1)
})

test('คัดลอกเพลงเป็นข้อความ: ข้อความที่พิมพ์ทุกหน้า เรียงตามหน้า', async () => {
  const { db } = await import('../src/lib/db.js')
  const { songAsText } = await import('../src/lib/projects.js')
  const { cancelScheduledSync } = await import('../src/lib/sync.js')
  await db.delete()
  await db.open()
  const handwriting = withPage(addPage(oldDoc), 1, { rev: 'r2', strokes: [], texts: [text('t2', 50, 'ฮุคใหม่')] })
  await db.projects.add({ id: 'p', title: 'เพลง', key: null, capo: 0, notesText: '', handwriting, deleted: false, createdAt: 1, updatedAt: 1, syncStatus: 'synced' })
  const result = await songAsText('p')
  cancelScheduledSync()
  assert.ok(result.indexOf('ท่อนแรก') < result.indexOf('ฮุคใหม่') && result.includes('ฮุคใหม่'))
})
