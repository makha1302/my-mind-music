import { useEffect } from 'react'
import Icon from './Icon'

// แผ่นเมนู ใช้ร่วมกันทั้งแอป: มือถือ = เลื่อนขึ้นจากล่างจอ, จอใหญ่ = กล่องกลางจอ
// แตะพื้นหลังมืดๆ / ปุ่มกากบาท / กด Esc (คอม/คีย์บอร์ด) = ปิด
export default function Sheet({ title, onClose, children }) {
  useEffect(() => {
    function onKey(event) {
      // Esc ในช่องพิมพ์ = ยกเลิกการพิมพ์ (เช่นเปลี่ยนชื่อ) ไม่ใช่ปิดแผ่น
      if (event.key !== 'Escape' || event.target.closest?.('input, textarea, dialog')) return
      onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-10 flex animate-fade flex-col justify-end bg-black/60 md:items-center md:justify-center md:p-6" onClick={onClose}>
      {/* หยุด click ไม่ให้ทะลุไปถึงพื้นหลัง ไม่งั้นแตะในแผ่นแล้วแผ่นจะปิด */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
        className="mx-auto flex max-h-[90dvh] w-full max-w-xl animate-sheet flex-col rounded-t-[20px] bg-neutral-900 md:rounded-[20px]"
      >
        <div className="flex shrink-0 items-center gap-2 py-2 pr-2 pl-5">
          <h2 className="min-w-0 flex-1 truncate font-semibold">{title}</h2>
          <button onClick={onClose} aria-label="ปิด" className="icon-btn text-neutral-400">
            <Icon name="close" />
          </button>
        </div>
        <div className="flex min-h-0 flex-col overflow-y-auto px-5 pt-1 pb-[max(1.25rem,env(safe-area-inset-bottom))]">{children}</div>
      </div>
    </div>
  )
}
