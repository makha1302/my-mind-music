// ปุ่มเลือก 1 อย่างจากหลายอย่าง: options = [[ค่า, ป้าย], ...]
// tabs = ใช้เป็นแท็บเปลี่ยนเนื้อหาข้างล่าง (โปรแกรมอ่านจอจะเรียกว่า "แท็บ")
export default function Segmented({ options, value, onChange, label, tabs = false, className = '' }) {
  return (
    <div className={`seg ${className}`} role={tabs ? 'tablist' : 'group'} aria-label={label}>
      {options.map(([option, text]) => (
        <button
          key={option}
          type="button"
          onClick={() => onChange(option)}
          {...(tabs ? { role: 'tab', 'aria-selected': value === option } : { 'aria-pressed': value === option })}
        >
          {text}
        </button>
      ))}
    </div>
  )
}
