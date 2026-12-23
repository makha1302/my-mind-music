import Icon from './Icon'

// เลือก capo 0–12 (ปุ่ม − / +) ใช้ทั้งหน้าหาชื่อคอร์ด และตั้ง capo ของโปรเจกต์
export default function CapoPicker({ value, onChange, label = 'Capo' }) {
  const button = 'flex size-10 items-center justify-center rounded-[10px] bg-neutral-800 active:bg-neutral-700 disabled:opacity-30'
  return (
    <div className="flex items-center gap-2">
      <span className="label mr-1">{label}</span>
      <button onClick={() => onChange(value - 1)} disabled={value <= 0} className={button} aria-label="ลด capo">
        <Icon name="minus" />
      </button>
      <span className="w-16 text-center font-semibold tabular-nums">{value === 0 ? 'ไม่มี' : `ช่อง ${value}`}</span>
      <button onClick={() => onChange(value + 1)} disabled={value >= 12} className={button} aria-label="เพิ่ม capo">
        <Icon name="plus" />
      </button>
    </div>
  )
}
