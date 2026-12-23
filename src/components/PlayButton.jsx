import Icon from './Icon'

// ปุ่มเล่น/หยุดกลมๆ หน้าชื่อคลิป (วงกลม = เสียง ทั้งแอป) color = สีคีย์แบบทาพื้น (keyColor(key, { fill: true })) ใช้ตอนกำลังเล่น
export default function PlayButton({ playing, onClick, disabled, label, color }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={label ?? (playing ? 'หยุดเล่น' : 'เล่น')}
      title={label}
      style={playing && color ? { backgroundColor: color } : undefined}
      className={`flex size-11 shrink-0 items-center justify-center rounded-full transition-colors disabled:opacity-30 ${
        playing ? (color ? 'text-on-key' : 'bg-primary text-on-primary') : 'bg-neutral-800 text-neutral-100 active:bg-neutral-700'
      }`}
    >
      <Icon name={playing ? 'stop' : 'play'} />
    </button>
  )
}
