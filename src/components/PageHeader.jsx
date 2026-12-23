import Icon from './Icon'

// แถบหัวหน้าจอ ใช้ร่วมกันทุกหน้า
// onBack = มีปุ่มย้อนกลับทางซ้าย (หน้าที่อยู่ในเมนูหลักไม่ต้องมี), right = ปุ่มอื่นๆ ทางขวา
export default function PageHeader({ title, onBack, right }) {
  return (
    <header className="flex min-h-14 shrink-0 items-center gap-2 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2 md:px-6">
      {onBack && (
        <button onClick={onBack} aria-label="ย้อนกลับ" className="icon-btn -ml-2">
          <Icon name="back" className="size-6" />
        </button>
      )}
      <h1 className="min-w-0 flex-1 font-display text-2xl leading-normal font-semibold">{title}</h1>
      {right}
    </header>
  )
}
