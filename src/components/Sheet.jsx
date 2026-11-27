import { useEffect } from 'react'

// แผ่นเลื่อนขึ้นจากล่างจอ (แบบเดียวกับแผ่น "หมดไอเดีย") ใช้ร่วมกันหลายที่
// แตะพื้นหลังมืดๆ หรือกด Esc (คอม/คีย์บอร์ด) = ปิด, title = หัวข้อกลางแผ่น
export default function Sheet({ title, onClose, children }) {
  useEffect(() => {
    function onKey(event) {
      // Esc ในช่องพิมพ์ = ยกเลิกการพิมพ์ (เช่นเปลี่ยนชื่อ) ไม่ใช่ปิดแผ่น
      if (event.key !== 'Escape' || event.target.closest?.('input, textarea')) return
      onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-10 flex flex-col justify-end bg-black/60" onClick={onClose}>
      {/* หยุด click ไม่ให้ทะลุไปถึงพื้นหลัง ไม่งั้นแตะในแผ่นแล้วแผ่นจะปิด */}
      <div
        onClick={(event) => event.stopPropagation()}
        className="mx-auto flex max-h-[90dvh] w-full max-w-xl flex-col overflow-y-auto rounded-t-2xl bg-neutral-900 px-4 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
      >
        {title && <h2 className="mb-3 truncate text-center font-semibold">{title}</h2>}
        {children}
        <button onClick={onClose} className="mt-3 shrink-0 py-3 text-neutral-400">
          ปิด
        </button>
      </div>
    </div>
  )
}
