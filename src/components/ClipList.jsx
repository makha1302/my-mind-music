import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { db } from '../lib/db'
import { formatDuration } from '../lib/format'
import { useAnalyzingIds } from '../lib/analysis'
import { renameClip } from '../lib/ideas'
import { announcePlay, whenOtherPlays } from '../lib/playback'
import { supabase } from '../lib/supabase'
import { downloadAudio } from '../lib/sync'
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
  const [playingId, setPlayingId] = useState(null)
  // ตำแหน่งที่เล่นอยู่ (วินาที) ของคลิปที่กำลังเล่น
  const [position, setPosition] = useState(0)
  const [loadingId, setLoadingId] = useState(null)
  // ข้อความสั้นๆ ใต้คลิป เช่น "ต้องต่อเน็ตก่อน" { clipId, text }
  const [notice, setNotice] = useState(null)
  // ใช้ตัวเล่นเสียงตัวเดียวทั้งรายการ กดคลิปใหม่ คลิปเก่าจะหยุดเอง
  const audioRef = useRef(null)
  // คลิปไหนมีไฟล์เสียงอยู่ในเครื่องแล้ว (อ่านแค่คีย์ ไม่โหลดไฟล์)
  const localAudioIds = useLiveQuery(async () => new Set(await db.audio.toCollection().primaryKeys()), [])
  // คลิปที่เปิดแผ่น BPM/Key อยู่ (เก็บแค่ id แล้วหาจาก clips ทุกครั้ง แผ่นจะได้เห็นค่าล่าสุดเสมอ)
  const [tempoClipId, setTempoClipId] = useState(null)
  const tempoClip = clips?.find((clip) => clip.id === tempoClipId)
  const analyzingIds = useAnalyzingIds()
  const [menuClipId, setMenuClipId] = useState(null)
  const menuClip = clips?.find((clip) => clip.id === menuClipId)

  useEffect(() => {
    const audio = audioRef.current
    // หน้าเดียวอาจมีหลายรายการ (ตะกร้า + จากเครื่องอื่น) กดเล่นที่อื่น รายการนี้ต้องหยุด
    const stopListening = whenOtherPlays(audio, () => setPlayingId(null))
    return () => {
      stopListening()
      // ออกจากหน้านี้แล้วคืนหน่วยความจำของไฟล์ที่เปิดค้างไว้
      if (audio.src) URL.revokeObjectURL(audio.src)
    }
  }, [])

  // ไฟล์เสียงในเครื่อง ถ้าไม่มี (คลิปจากเครื่องอื่น) โหลดจากคลาวด์แล้วเก็บไว้
  async function loadAudio(clip) {
    const row = await db.audio.get(clip.id)
    if (row) return row.blob
    if (!navigator.onLine) throw new Error('ต้องต่อเน็ตก่อนฟังคลิปนี้ครั้งแรก')
    setLoadingId(clip.id)
    try {
      return await downloadAudio(clip)
    } catch (error) {
      console.warn('โหลดไฟล์เสียงไม่สำเร็จ', clip.id, error)
      throw new Error('โหลดไฟล์เสียงไม่สำเร็จ ลองใหม่อีกที')
    } finally {
      setLoadingId(null)
    }
  }

  async function togglePlay(clip) {
    const audio = audioRef.current
    setNotice(null)
    if (playingId === clip.id) {
      audio.pause()
      setPlayingId(null)
      return
    }

    // โหลดไฟล์เสียงตอนกดฟังเท่านั้น ไม่โหลดทุกคลิปตอนเปิดหน้า
    let blob
    try {
      blob = await loadAudio(clip)
    } catch (error) {
      setNotice({ clipId: clip.id, text: error.message })
      return
    }

    if (audio.src) URL.revokeObjectURL(audio.src)
    audio.src = URL.createObjectURL(blob)
    announcePlay(audio)
    setPosition(0)
    setPlayingId(clip.id)
    try {
      await audio.play()
    } catch (error) {
      setPlayingId(null)
      // Safari ไม่ยอมเล่นถ้ารอโหลดนานจนไม่นับว่าเป็นการแตะของผู้ใช้แล้ว ไฟล์อยู่ในเครื่องแล้ว แตะอีกทีเล่นได้เลย
      if (error.name === 'NotAllowedError') setNotice({ clipId: clip.id, text: 'โหลดเสร็จแล้ว แตะอีกครั้งเพื่อฟัง' })
      else setNotice({ clipId: clip.id, text: 'เล่นคลิปนี้ไม่ได้ (เครื่องนี้อาจไม่รองรับไฟล์ชนิดนี้)' })
    }
  }

  function syncState(clip) {
    if (clip.syncStatus !== 'synced') return 'waiting'
    // ระหว่างรอรายการไฟล์ในเครื่อง ให้ถือว่ามีไว้ก่อน ไอคอนจะได้ไม่กะพริบ
    return !localAudioIds || localAudioIds.has(clip.id) ? 'synced' : 'remote'
  }

  return (
    <>
      <audio
        ref={audioRef}
        hidden
        onEnded={() => setPlayingId(null)}
        onTimeUpdate={(event) => setPosition(event.currentTarget.currentTime)}
      />

      {clips?.length === 0 && (typeof emptyText === 'string' ? <p className="py-8 text-center text-neutral-400">{emptyText}</p> : emptyText)}

      <ul className="divide-y divide-neutral-800">
        {clips?.map((clip) => (
          <AudioRow
            key={clip.id}
            item={clip}
            position={playingId === clip.id ? position : null}
            loading={loadingId === clip.id}
            ready={localAudioIds?.has(clip.id) ?? false}
            onToggle={() => togglePlay(clip)}
            onSeek={(seconds) => {
              audioRef.current.currentTime = seconds
              setPosition(seconds)
            }}
            onRename={(name) => renameClip(clip.id, name)}
            notice={notice?.clipId === clip.id && notice.text}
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
