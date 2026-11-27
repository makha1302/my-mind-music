import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { db } from '../lib/db'
import { formatDuration } from '../lib/format'
import { announcePlay, whenOtherPlays } from '../lib/playback'
import { deleteVocal, getVocals, renameVocal } from '../lib/projects'
import { downloadAudio } from '../lib/sync'
import EditableName from './EditableName'
import SeekBar from './SeekBar'
import RecordButton from './RecordButton'

// เสียงร้องในโปรเจกต์ (SPEC 4.4): อัดสดตามเนื้อได้ในหน้านี้ เป็นรายการไฟล์เรียงไว้
// ตั้งชื่อเองว่าท่อนอะไร (ชื่อเริ่มต้นเป็นวันเวลา) ไม่ผูกกับท่อนในเนื้อเพลง
export default function VocalList({ projectId }) {
  const vocals = useLiveQuery(() => getVocals(projectId), [projectId])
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

  async function toggle(vocal) {
    const audio = audioRef.current
    setNotice(null)
    if (playingId === vocal.id) {
      audio.pause()
      setPlayingId(null)
      return
    }
    let blob = (await db.audio.get(vocal.id))?.blob
    if (!blob) {
      if (!navigator.onLine) {
        setNotice({ id: vocal.id, text: 'ต้องต่อเน็ตก่อนฟังครั้งแรก' })
        return
      }
      try {
        blob = await downloadAudio(vocal, 'project-vocals')
      } catch {
        setNotice({ id: vocal.id, text: 'โหลดไฟล์ไม่สำเร็จ ลองใหม่อีกที' })
        return
      }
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
      <div className="flex justify-center py-2">
        <RecordButton kind="vocal" projectId={projectId} compact />
      </div>

      {vocals?.length === 0 && <p className="py-4 text-center text-neutral-500">ยังไม่มีเสียงร้อง กดปุ่มแดงเพื่ออัด</p>}

      <ul className="divide-y divide-neutral-800">
        {vocals?.map((vocal) => {
          const isRecording = vocal.status === 'recording'
          const isPlaying = playingId === vocal.id
          const remoteOnly = !isRecording && localAudioIds && !localAudioIds.has(vocal.id)
          return (
            <li key={vocal.id} className="flex items-center gap-3 py-3">
              <button
                onClick={() => toggle(vocal)}
                disabled={isRecording}
                aria-label={isPlaying ? 'หยุดเล่น' : 'เล่น'}
                className="flex size-11 shrink-0 items-center justify-center rounded-full bg-neutral-800 disabled:opacity-30"
              >
                <svg viewBox="0 0 24 24" className="size-5 fill-current" aria-hidden="true">
                  {isPlaying ? <rect x="6" y="6" width="12" height="12" rx="1.5" /> : <path d="M8 5.5v13l10.5-6.5z" />}
                </svg>
              </button>
              <div className="min-w-0 flex-1">
                <EditableName value={vocal.name} onSave={(name) => renameVocal(vocal.id, name)} />
                <p className="text-sm text-neutral-500">
                  {isRecording ? 'กำลังอัด...' : formatDuration(vocal.duration)}
                  {!isRecording && (vocal.syncStatus === 'synced' ? (remoteOnly ? ' · ⬇ บนคลาวด์' : ' · ☁') : ' · รอขึ้นคลาวด์')}
                </p>
                {notice?.id === vocal.id && <p className="text-sm text-amber-400">{notice.text}</p>}
                {isPlaying && (
                  <SeekBar
                    position={position}
                    duration={vocal.duration}
                    onSeek={(seconds) => {
                      audioRef.current.currentTime = seconds
                      setPosition(seconds)
                    }}
                  />
                )}
              </div>
              {!isRecording && (
                <button
                  onClick={() => window.confirm(`ลบ "${vocal.name}"?`) && deleteVocal(vocal.id)}
                  className="rounded-full px-3 py-2 text-sm text-neutral-500 active:bg-neutral-800"
                  aria-label="ลบเสียงร้อง"
                >
                  ลบ
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
