import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { shareAudioFile } from '../lib/audioFile'
import { askConfirm } from '../lib/confirm'
import { db } from '../lib/db'
import { formatDuration } from '../lib/format'
import { announcePlay, whenOtherPlays } from '../lib/playback'
import { deleteVocal, getLinkedClips, getVocals, renameVocal } from '../lib/projects'
import { supabase } from '../lib/supabase'
import { downloadAudio } from '../lib/sync'
import AudioRow from './AudioRow'
import { SyncIcon } from './ClipList'
import EmptyState from './EmptyState'
import Icon from './Icon'
import Metronome from './Metronome'
import RecordButton from './RecordButton'

// เสียงร้องในโปรเจกต์ (SPEC 4.4): อัดสดตามเนื้อได้ในหน้านี้ เป็นรายการไฟล์เรียงไว้
// ตั้งชื่อเองว่าท่อนอะไร (ชื่อเริ่มต้นเป็นวันเวลา) ไม่ผูกกับท่อนในเนื้อเพลง
export default function VocalList({ projectId }) {
  const vocals = useLiveQuery(() => getVocals(projectId), [projectId])
  // BPM จากคลิปไอเดียที่ผูกไว้ (อันแรกที่มีผล) ไว้ตั้งเมโทรนอม
  const linkedBpm = useLiveQuery(async () => (await getLinkedClips(projectId)).find((clip) => clip.bpm)?.bpm ?? null, [projectId])
  const localAudioIds = useLiveQuery(async () => new Set(await db.audio.toCollection().primaryKeys()), [])
  const [playingId, setPlayingId] = useState(null)
  // ตำแหน่งที่เล่นอยู่ (วินาที) ของคลิปที่กำลังเล่น
  const [position, setPosition] = useState(0)
  const [notice, setNotice] = useState(null)
  const audioRef = useRef(null)

  useEffect(() => {
    const audio = audioRef.current
    const stop = whenOtherPlays(audio, () => setPlayingId(null))
    return () => {
      stop()
      if (audio.src) URL.revokeObjectURL(audio.src)
    }
  }, [])

  // ไฟล์เสียงร้องในเครื่อง ถ้าไม่มี (อัดจากเครื่องอื่น) โหลดจากคลาวด์แล้วเก็บไว้
  async function loadBlob(vocal) {
    const row = await db.audio.get(vocal.id)
    if (row) return row.blob
    if (!navigator.onLine) throw new Error('ต้องต่อเน็ตก่อน (ไฟล์นี้ยังไม่ได้โหลดลงเครื่อง)')
    return downloadAudio(vocal, 'project-vocals')
  }

  async function share(vocal) {
    setNotice(null)
    try {
      const result = await shareAudioFile(await loadBlob(vocal), vocal)
      if (result === 'downloaded') setNotice({ id: vocal.id, text: 'บันทึกไฟล์แล้ว (ดูในโฟลเดอร์ดาวน์โหลด)' })
    } catch (error) {
      setNotice({ id: vocal.id, text: error.message })
    }
  }

  async function toggle(vocal) {
    const audio = audioRef.current
    setNotice(null)
    if (playingId === vocal.id) {
      audio.pause()
      setPlayingId(null)
      return
    }
    let blob
    try {
      blob = await loadBlob(vocal)
    } catch (error) {
      setNotice({ id: vocal.id, text: navigator.onLine ? 'โหลดไฟล์ไม่สำเร็จ ลองใหม่อีกที' : error.message })
      return
    }
    if (audio.src) URL.revokeObjectURL(audio.src)
    audio.src = URL.createObjectURL(blob)
    announcePlay(audio)
    setPosition(0)
    setPlayingId(vocal.id)
    try {
      await audio.play()
    } catch {
      setPlayingId(null)
      setNotice({ id: vocal.id, text: 'แตะอีกครั้งเพื่อฟัง' })
    }
  }

  return (
    <section>
      <audio
        ref={audioRef}
        hidden
        onEnded={() => setPlayingId(null)}
        onTimeUpdate={(event) => setPosition(event.currentTarget.currentTime)}
      />
      <Metronome storageKey={`metronome:${projectId}`} suggestedBpm={linkedBpm} />
      <div className="mt-2">
        <RecordButton kind="vocal" projectId={projectId} compact />
      </div>

      {vocals?.length === 0 && <EmptyState title="ยังไม่มีเสียงร้อง">อัดทีละท่อนแล้วตั้งชื่อเอง เช่น "ท่อนฮุก take 2"</EmptyState>}

      <ul className="mt-2 divide-y divide-neutral-800">
        {vocals?.map((vocal) => {
          const isPlaying = playingId === vocal.id
          const local = localAudioIds?.has(vocal.id) ?? false
          return (
            <AudioRow
              key={vocal.id}
              item={vocal}
              position={isPlaying ? position : null}
              ready={local}
              onToggle={() => toggle(vocal)}
              onSeek={(seconds) => {
                audioRef.current.currentTime = seconds
                setPosition(seconds)
              }}
              onRename={(name) => renameVocal(vocal.id, name)}
              notice={notice?.id === vocal.id && notice.text}
              meta={
                <>
                  <span>{isPlaying ? `${formatDuration(position)} / ${formatDuration(vocal.duration)}` : formatDuration(vocal.duration)}</span>
                  {supabase && <SyncIcon state={vocal.syncStatus !== 'synced' ? 'waiting' : local || !localAudioIds ? 'synced' : 'remote'} />}
                </>
              }
              actions={
                <div className="-mr-2 flex shrink-0">
                  <button onClick={() => share(vocal)} aria-label="แชร์เสียงร้อง" title="แชร์ / บันทึกไฟล์" className="icon-btn text-neutral-400">
                    <Icon name="share" />
                  </button>
                  <button
                    onClick={async () => {
                      if (await askConfirm({ title: `ลบ "${vocal.name}"?`, detail: 'เสียงร้องนี้จะหายจากทุกเครื่อง', action: 'ลบเสียงร้อง' })) deleteVocal(vocal.id)
                    }}
                    aria-label="ลบเสียงร้อง"
                    title="ลบเสียงร้อง"
                    className="icon-btn text-neutral-400"
                  >
                    <Icon name="trash" />
                  </button>
                </div>
              }
            />
          )
        })}
      </ul>
    </section>
  )
}
