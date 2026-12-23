import KeyChip from './KeyChip'
import KeyGrid from './KeyGrid'
import Sheet from './Sheet'

// Key ของเพลง + ทางลัด: คีย์จากคลิปไอเดียที่ผูกไว้ / children = ของที่อยู่ใต้ตัวเลือกคีย์ (BPM, capo) / extraSuggestions = ทางลัดอื่นในแถวเดียวกัน
export default function KeyPickerSheet({ title = 'Key ของเพลง', value, suggestions = [], extraSuggestions, onPick, onClose, children }) {
  return (
    <Sheet title={title} onClose={onClose}>
      {(suggestions.length > 0 || extraSuggestions) && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className="label">จากคลิปที่ผูกไว้</span>
          {suggestions.map((key) => (
            <button key={key} onClick={() => onPick(key)} className="btn btn-sm">
              <KeyChip value={key} />
              {key}
            </button>
          ))}
          {extraSuggestions}
        </div>
      )}
      <KeyGrid value={value} onPick={onPick} />
      {children && <div className="mt-5 flex flex-col gap-3">{children}</div>}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button onClick={() => onPick(null)} disabled={!value} className="btn">
          ไม่ระบุคีย์
        </button>
        <button onClick={onClose} className="btn btn-primary">
          เสร็จ
        </button>
      </div>
    </Sheet>
  )
}
