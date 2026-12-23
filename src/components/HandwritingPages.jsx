import { useCallback, useEffect, useRef, useState } from 'react'
import { addPage, docPages, isPageEmpty, movePage, normalizeDoc, pageDoc, removePage, withPageId } from '../lib/handwriting'
import { askConfirm } from '../lib/confirm'
import HandwritingCanvas from './HandwritingCanvas'
import Icon from './Icon'

// หน้าเนื้อเพลงหลายหน้า: แถบเลือกหน้า + กระดาษลายมือของหน้าที่เลือก
// เช่น หน้า 1 = เนื้อร่างแรก, หน้า 2 = ท่อนฮุคแบบใหม่ (ไม่ต้องเขียนต่อท้ายยาวลงไปเรื่อยๆ)
// ตัวเขียน (HandwritingCanvas) แก้ทีละหน้าเหมือนเดิม ตัวนี้แค่หยิบหน้าออกจากเล่ม/ใส่กลับ
// เปลี่ยนหน้า = ตัวเขียนเซฟหน้าเดิมก่อน (ตอนถูกถอด) แล้วเปิดหน้าใหม่ ประวัติเลิกทำแยกตามหน้า สลับกลับมาเลิกทำต่อได้
export default function HandwritingPages({ value, onChange }) {
  const [doc, setDoc] = useState(() => normalizeDoc(value))
  const [index, setIndex] = useState(0)
  // เล่มล่าสุด (อ่านในฟังก์ชันเซฟ ซึ่งอาจถูกเรียกตอนตัวเขียนถูกถอด ก่อน state รอบใหม่จะมา)
  const docRef = useRef(doc)
  // rev ที่เครื่องนี้เซฟเอง: ถ้าค่าเก่าของเราวนกลับมาช้า (เซฟติดกันหลายครั้ง) ไม่เอามาทับของใหม่กว่า
  const ownRevs = useRef(new Set())
  // ประวัติเลิกทำของแต่ละหน้า (id หน้า → ประวัติ) อยู่ในหน่วยความจำ ปิดเพลงแล้วหาย
  const [histories] = useState(() => new Map())
  // หน้าตาล่าสุดที่ตัวเขียนเห็น (ก่อนเซฟจริง 1 วิ) ใช้ดูว่าหน้าว่างแล้วหรือยังตอนกดลบ
  const [live] = useState(() => new Map())

  // เล่มเปลี่ยนจากข้างนอก (ซิงก์จากอีกเครื่อง / กู้คืน) → ใช้ของใหม่
  useEffect(() => {
    const incoming = normalizeDoc(value)
    if (incoming.rev === docRef.current.rev || ownRevs.current.has(incoming.rev)) return
    docRef.current = incoming
    setDoc(incoming)
  }, [value])

  const commit = useCallback(
    (next) => {
      docRef.current = next
      ownRevs.current.add(next.rev)
      setDoc(next)
      onChange(next)
    },
    [onChange],
  )

  const pages = docPages(doc)
  const current = Math.min(index, pages.length - 1)

  // ฟังก์ชันเซฟผูกกับ id ของหน้า (ไม่ใช่ลำดับ): ตัวเขียนของหน้าเดิมเซฟตอนถูกถอด จะได้ใส่กลับถูกหน้า
  // และถ้าหน้านั้นเพิ่งถูกลบ ของที่ค้างเซฟก็ทิ้งไป ไม่ไปทับหน้าที่เลื่อนขึ้นมาแทน
  const pageId = pages[current].id
  const savePage = useCallback(
    (id, page) => {
      const next = withPageId(docRef.current, id, page)
      if (next) commit(next)
    },
    [commit],
  )

  function newPage() {
    const next = addPage(docRef.current)
    commit(next)
    setIndex(docPages(next).length - 1)
  }

  async function deletePage() {
    if (!isPageEmpty(live.get(pageId) ?? pages[current])) {
      const sure = await askConfirm({ title: `ลบหน้า ${current + 1}?`, detail: 'ลายมือในหน้านี้หายหมด เลิกทำไม่ได้', action: 'ลบหน้านี้' })
      if (!sure) return
    }
    // หาลำดับใหม่จาก id: ระหว่างที่ถามอยู่ เล่มอาจเปลี่ยนจากการซิงก์ (หน้าเลื่อนลำดับ หรือถูกลบไปแล้ว)
    const at = docPages(docRef.current).findIndex((page) => page.id === pageId)
    if (at < 0 || docPages(docRef.current).length < 2) return
    histories.delete(pageId)
    live.delete(pageId)
    commit(removePage(docRef.current, at))
    setIndex(Math.max(0, at - 1))
  }

  // ย้ายหน้าปัจจุบันไปซ้าย/ขวา 1 ช่อง (id หน้าไม่เปลี่ยน ตัวเขียนไม่ถูกถอด เขียนค้างอยู่ก็ไม่หาย)
  function shiftPage(step) {
    const to = current + step
    if (to < 0 || to >= pages.length) return
    commit(movePage(docRef.current, current, to))
    setIndex(to)
  }

  return (
    <div className="flex flex-col">
      <div className="flex items-center">
        {/* หน้าเดียว ไม่ต้องมีเลขหน้าให้เลือก โชว์แค่ปุ่มเพิ่มหน้า */}
        {pages.length > 1 && (
          <div className="flex min-w-0 items-center overflow-x-auto" role="tablist" aria-label="หน้าเนื้อเพลง">
            {pages.map((page, i) => (
              <button
                key={page.id}
                role="tab"
                aria-selected={i === current}
                aria-label={`หน้า ${i + 1}`}
                onClick={() => setIndex(i)}
                className={`flex h-10 min-w-10 shrink-0 items-center justify-center rounded-[10px] text-sm tabular-nums transition-colors ${i === current ? 'bg-neutral-700 font-semibold text-neutral-100' : 'text-neutral-400 active:bg-neutral-800'}`}
              >
                {i + 1}
              </button>
            ))}
          </div>
        )}
        <button onClick={newPage} className={`flex h-10 shrink-0 items-center gap-1.5 rounded-[10px] px-2.5 text-sm text-neutral-300 active:bg-neutral-800 ${pages.length > 1 ? '' : '-ml-2'}`}>
          <Icon name="plus" className="size-4" />
          {pages.length > 1 ? <span className="max-sm:sr-only">หน้าใหม่</span> : 'หน้าใหม่'}
        </button>
        {pages.length > 1 && (
          <div className="ml-auto flex shrink-0 items-center">
            <button onClick={() => shiftPage(-1)} disabled={current === 0} aria-label="ย้ายหน้านี้ไปก่อนหน้า" title="ย้ายหน้านี้ไปก่อนหน้า" className="icon-btn">
              <Icon name="left" />
            </button>
            <button
              onClick={() => shiftPage(1)}
              disabled={current === pages.length - 1}
              aria-label="ย้ายหน้านี้ไปถัดไป"
              title="ย้ายหน้านี้ไปถัดไป"
              className="icon-btn"
            >
              <Icon name="right" />
            </button>
            <button onClick={deletePage} className="flex h-10 items-center rounded-[10px] px-2.5 text-sm text-red-400 active:bg-neutral-800">
              ลบหน้านี้
            </button>
          </div>
        )}
      </div>
      {/* key ตามหน้า: เปลี่ยนหน้า = ถอดตัวเขียนเดิม (เซฟ) แล้วเปิดตัวใหม่ */}
      <PageCanvas key={pageId} pageId={pageId} value={pageDoc(doc, current)} onSave={savePage} histories={histories} live={live} />
    </div>
  )
}

// ตัวเขียนของหน้าเดียว: ฟังก์ชันเซฟจำ id หน้าของตัวเองไว้ (แม้หน้าในแถบจะเลื่อนลำดับไปแล้ว)
function PageCanvas({ pageId, value, onSave, histories, live }) {
  const onChange = useCallback((page) => onSave(pageId, page), [onSave, pageId])
  const onHistory = useCallback((history) => histories.set(pageId, history), [histories, pageId])
  const onEdit = useCallback((page) => live.set(pageId, page), [live, pageId])
  return (
    <HandwritingCanvas
      value={value}
      onChange={onChange}
      savedHistory={histories.get(pageId)}
      onHistory={onHistory}
      onEdit={onEdit}
    />
  )
}
