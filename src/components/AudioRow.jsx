import { keyColor } from '../lib/music/keyColor'
import EditableName from './EditableName'
import PlayButton from './PlayButton'
import Waveform from './Waveform'

// แถวเสียง 1 อัน ใช้ทั้งคลิปในห้องไอเดียและเสียงร้องในเพลง:
// ปุ่มเล่น | ชื่อ (แตะเพื่อแก้) + คลื่นเสียง (ตอนเล่นลากได้) + รายละเอียด | ปุ่มท้ายแถว
// item = แถวจาก DB, position = วินาทีที่เล่นอยู่ (null = ไม่ได้เล่น), ready = มีไฟล์เสียงในเครื่องแล้ว
export default function AudioRow({ item, position, loading, ready, onToggle, onSeek, getTime, onRename, meta, notice, actions }) {
  const recording = item.status === 'recording'
  const color = keyColor(item.key)
  return (
    <li className="flex items-start gap-3 py-3">
      <PlayButton playing={position != null} onClick={onToggle} disabled={recording || loading} color={keyColor(item.key, { fill: true })} />
      <div className="min-w-0 flex-1">
        <EditableName value={item.name} onSave={onRename} className="font-medium" />
        {recording ? (
          <p className="text-sm text-red-400">กำลังอัด...</p>
        ) : (
          <>
            <Waveform id={item.id} ready={ready} duration={item.duration} position={position} getTime={getTime} onSeek={onSeek} color={color} />
            <div className="mt-0.5 flex min-h-7 flex-wrap items-center gap-x-2 text-sm text-neutral-400 tabular-nums">{meta}</div>
          </>
        )}
        {notice && <p className="text-sm text-amber-400">{notice}</p>}
      </div>
      {!recording && actions}
    </li>
  )
}
