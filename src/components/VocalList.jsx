import { useLiveQuery } from 'dexie-react-hooks'
import { shareAudioFile } from '../lib/audioFile'
import { askConfirm } from '../lib/confirm'
import { db } from '../lib/db'
import { formatDuration } from '../lib/format'
import { deleteVocal, getLinkedClips, getVocals, renameVocal } from '../lib/projects'
import { supabase } from '../lib/supabase'
import { loadAudio, usePlayer } from '../lib/usePlayer'
import AudioRow from './AudioRow'
import { SyncIcon } from './ClipList'
import EmptyState from './EmptyState'
import Icon from './Icon'
import Metronome from './Metronome'
import RecordButton from './RecordButton'

// เสียงร้องในโปรเจกต์ (SPEC 4.4): อัดสดตามเนื้อได้ในหน้านี้ เป็นรายการไฟล์เรียงไว้
// ตั้งชื่อเองว่าท่อนอะไร (ชื่อเริ่มต้นเป็นวันเวลา) ไม่ผูกกับท่อนในเนื้อเพลง
export default function VocalList({ project }) {
  const projectId = project.id
  const vocals = useLiveQuery(() => getVocals(projectId), [projectId])
  // ยังไม่ได้ตั้ง BPM ของเพลง → ใช้จากคลิปไอเดียที่ผูกไว้ (อันแรกที่มีผล)
  const linkedBpm = useLiveQuery(async () => (await getLinkedClips(projectId)).find((clip) => clip.bpm)?.bpm ?? null, [projectId])
  const localAudioIds = useLiveQuery(async () => new Set(await db.audio.toCollection().primaryKeys()), [])
  const [{ playingId, loadingId, position, notice }, player] = usePlayer(vocals, 'project-vocals')

  async function share(vocal) {
    player.setNotice(null)
    try {
      const result = await shareAudioFile(await loadAudio(vocal, 'project-vocals'), vocal)
      if (result === 'downloaded') player.setNotice({ id: vocal.id, text: 'บันทึกไฟล์แล้ว (ดูในโฟลเดอร์ดาวน์โหลด)' })
    } catch (error) {
      player.setNotice({ id: vocal.id, text: error.message })
    }
  }

  return (
    <section>
      <Metronome storageKey={`metronome:${projectId}`} suggestedBpm={project.bpm ?? linkedBpm} source={project.bpm ? 'ของเพลง' : 'จากคลิปที่ผูก'} />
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
              loading={loadingId === vocal.id}
              onToggle={() => player.toggle(vocal)}
              onSeek={player.seek}
              getTime={player.time}
              onRename={(name) => renameVocal(vocal.id, name)}
              notice={notice?.id === vocal.id && notice.text}
              meta={
                <>
                  <span>{isPlaying ? `${formatDuration(position)} / ${formatDuration(vocal.duration)}` : formatDuration(vocal.duration)}</span>
                  {supabase && <SyncIcon state={vocal.syncStatus !== 'synced' ? 'waiting' : local || !localAudioIds ? 'synced' : 'remote'} />}
                  {loadingId === vocal.id && <span>กำลังโหลด...</span>}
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
