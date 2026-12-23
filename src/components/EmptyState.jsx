// หน้าที่ยังไม่มีอะไร: บอกว่าทำอะไรต่อได้ + ปุ่ม (ถ้ามี)
export default function EmptyState({ title, children, action }) {
  return (
    <div className="mx-auto flex max-w-sm flex-col items-center gap-2 px-6 py-14 text-center">
      <p className="font-display text-xl font-semibold">{title}</p>
      {children && <p className="text-sm text-neutral-400">{children}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  )
}
