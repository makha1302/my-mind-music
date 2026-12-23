import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../lib/db'
import { formatDuration } from '../lib/format'
import { useAnalyzingIds } from '../lib/analysis'
import { renameClip } from '../lib/ideas'
import { supabase } from '../lib/supabase'
import { usePlayer } from '../lib/usePlayer'
import AudioRow from './AudioRow'
import ClipMenuSheet from './ClipMenuSheet'
import Icon from './Icon'
import KeyChip from './KeyChip'
import TempoKeySheet from './TempoKeySheet'

const SYNC_ICONS = {
  waiting: ['waiting', 'รอขึ้นคลาวด์'],
  synced: ['cloud', 'ขึ้นคลาวด์แล้ว'],
  remote: ['download', 'อยู่บนคลาวด์ ยังไม่ได้โหลดลงเครื่องนี้'],
}

// ไอคอนเล็กข้างความยาว: นาฬิกา = รอขึ้นคลาวด์, เมฆ = ขึ้นแล้ว, ลูกศรลง = ยังไม่ได้โหลดลงเครื่องนี้
// สีจางๆ ไม่แย่งสายตา (ไม่โชว์ถ้ายังไม่ได้ตั้งค่า Supabase)
export function SyncIcon({ state }) {
  const [icon, label] = SYNC_ICONS[state]
  return (
    <span role="img" aria-label={label} title={label} className="text-neutral-500">
      <Icon name={icon} className="size-3.5" />
    </span>
  )
}

// รายการคลิป ใช้ได้ทั้งในตะกร้าและในโฟลเดอร์ หน้าที่เรียกเป็นคนบอกว่าจะโชว์คลิปไหน
// clips เป็น undefined ระหว่างโหลดครั้งแรก (จาก useLiveQuery) ก็ยังไม่ต้องโชว์อะไร
// renderActions(clip) = ปุ่มท้ายแถวแทนเมนู ⋯ (เช่น "เลิกผูก" ในหน้าโปรเจกต์)
export default function ClipList({ clips, emptyText, renderActions }) {
  // ใช้ตัวเล่นเสียงตัวเดียวทั้งรายการ กดคลิปใหม่ คลิปเก่าจะหยุดเอง
  const [{ playingId, loadingId, position, notice }, player] = usePlayer(clips, 'idea-clips')
  // คลิปไหนมีไฟล์เสียงอยู่ในเครื่องแล้ว (อ่านแค่คีย์ ไม่โหลดไฟล์)
  const localAudioIds = useLiveQuery(async () => new Set(await db.audio.toCollection().primaryKeys()), [])
  // คลิปที่เปิดแผ่น BPM/Key อยู่ (เก็บแค่ id แล้วหาจาก clips ทุกครั้ง แผ่นจะได้เห็นค่าล่าสุดเสมอ)
  const [tempoClipId, setTempoClipId] = useState(null)
  const tempoClip = clips?.find((clip) => clip.id === tempoClipId)
  const analyzingIds = useAnalyzingIds()
  const [menuClipId, setMenuClipId] = useState(null)
  const menuClip = clips?.find((clip) => clip.id === menuClipId)

  function syncState(clip) {
    if (clip.syncStatus !== 'synced') return 'waiting'
    // ระหว่างรอรายการไฟล์ในเครื่อง ให้ถือว่ามีไว้ก่อน ไอคอนจะได้ไม่กะพริบ
    return !localAudioIds || localAudioIds.has(clip.id) ? 'synced' : 'remote'
  }

  return (
    <>
      {clips?.length === 0 && (typeof emptyText === 'string' ? <p className="py-8 text-center text-neutral-400">{emptyText}</p> : emptyText)}

      <ul className="divide-y divide-neutral-800">
        {clips?.map((clip) => (
          <AudioRow
            key={clip.id}
            item={clip}
            position={playingId === clip.id ? position : null}
            loading={loadingId === clip.id}
            ready={localAudioIds?.has(clip.id) ?? false}
            onToggle={() => player.toggle(clip)}
            onSeek={player.seek}
            getTime={player.time}
            onRename={(name) => renameClip(clip.id, name)}
            notice={notice?.id === clip.id && notice.text}
            meta={
              <>
                <span>{playingId === clip.id ? `${formatDuration(position)} / ${formatDuration(clip.duration)}` : formatDuration(clip.duration)}</span>
                {supabase && <SyncIcon state={syncState(clip)} />}
                {loadingId === clip.id && <span>กำลังโหลด...</span>}
                <TempoKeyButton clip={clip} analyzing={analyzingIds.has(clip.id)} onOpen={() => setTempoClipId(clip.id)} />
              </>
            }
            actions={
              renderActions ? (
                renderActions(clip)
              ) : (
                <button onClick={() => setMenuClipId(clip.id)} aria-label="ตัวเลือกคลิป" className="icon-btn -mr-2 text-neutral-400">
                  <Icon name="more" />
                </button>
              )
            }
          />
        ))}
      </ul>

      {tempoClip && <TempoKeySheet clip={tempoClip} onClose={() => setTempoClipId(null)} />}
      {menuClip && <ClipMenuSheet clip={menuClip} onClose={() => setMenuClipId(null)} />}
    </>
  )
}

// "92 BPM [Am]" ต่อท้ายความยาวคลิป แตะเพื่อเปิดแผ่นแก้ / ยังไม่มีผล = ปุ่มชวนให้หา
// "?" = ตัววิเคราะห์ไม่ค่อยแน่ใจ ลองเช็ก (แตะ tap tempo / ดูคีย์ใกล้เคียง)
function TempoKeyButton({ clip, analyzing, onOpen }) {
  const found = clip.bpm != null || clip.key
  return (
    <button onClick={onOpen} className="-my-2 flex min-h-11 items-center gap-2 rounded-lg px-1 active:bg-neutral-800">
      {analyzing ? (
        'กำลังหา BPM/Key...'
      ) : found ? (
        <>
          {clip.bpm != null && (
            <span>
              {clip.bpm} BPM{clip.bpmUnsure && '?'}
            </span>
          )}
          <KeyChip value={clip.key} unsure={clip.keyUnsure} />
        </>
      ) : (
        <span className="underline decoration-neutral-600 underline-offset-4">หา BPM/Key</span>
      )}
    </button>
  )
}
