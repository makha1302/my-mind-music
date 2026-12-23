import { useEffect, useRef, useState } from 'react'
import { registerConfirm } from '../lib/confirm'

// กล่องถามก่อนลบ (ดู lib/confirm.js) ใช้ <dialog> ของเบราว์เซอร์: กันกดทะลุ, Esc = ยกเลิก, โฟกัสอยู่ในกล่องให้เอง
export default function ConfirmDialog() {
  const [question, setQuestion] = useState(null)
  const dialogRef = useRef(null)

  useEffect(() => registerConfirm(setQuestion), [])
  useEffect(() => {
    if (question) dialogRef.current?.showModal()
  }, [question])

  if (!question) return null

  function answer(value) {
    question.resolve(value)
    setQuestion(null)
  }

  return (
    <dialog
      ref={dialogRef}
      onCancel={(event) => {
        event.preventDefault()
        answer(false)
      }}
      onKeyDown={(event) => {
        // Esc ปิดแค่กล่องนี้ ไม่ให้แผ่นที่เปิดอยู่ข้างหลังปิดตาม
        if (event.key === 'Escape') event.stopPropagation()
      }}
      onClick={(event) => event.target === event.currentTarget && answer(false)}
      aria-labelledby="confirm-title"
      className="m-auto w-[min(22rem,calc(100vw-2rem))] animate-sheet rounded-2xl bg-neutral-900 text-neutral-100 ring-1 ring-neutral-700 backdrop:bg-black/60"
    >
      <div className="p-5">
        <h2 id="confirm-title" className="text-lg font-semibold break-words">
          {question.title}
        </h2>
        {question.detail && <p className="mt-1.5 text-sm text-neutral-300">{question.detail}</p>}
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button autoFocus onClick={() => answer(false)} className="btn">
            ยกเลิก
          </button>
          <button
            onClick={() => answer(true)}
            className={`btn ${question.danger === false ? 'btn-primary' : 'bg-red-600 text-white active:bg-red-700'}`}
          >
            {question.action ?? 'ตกลง'}
          </button>
        </div>
      </div>
    </dialog>
  )
}
