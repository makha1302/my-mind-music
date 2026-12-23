import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import ClipList from '../components/ClipList'
import EditableName from '../components/EditableName'
import EmptyState from '../components/EmptyState'
import Icon from '../components/Icon'
import ImportAudioButton from '../components/ImportAudioButton'
import PageHeader from '../components/PageHeader'
import { analyzeMissing } from '../lib/analysis'
import { askConfirm } from '../lib/confirm'
import { db } from '../lib/db'
import { deleteFolder, getFolderClips, renameFolder } from '../lib/ideas'
import { goBack } from '../lib/useHashRoute'

// คลิปในโฟลเดอร์เดียว แตะชื่อโฟลเดอร์บนหัวเพื่อเปลี่ยนชื่อได้
export default function FolderPage({ id }) {
  // แปลง "ไม่เจอ" เป็น null เพราะ useLiveQuery คืน undefined ระหว่างกำลังโหลด จะได้แยกออก
  const folder = useLiveQuery(async () => (await db.folders.get(id)) ?? null, [id])
  const clips = useLiveQuery(() => getFolderClips(id), [id])

  return (
    <>
      <PageHeader
        title={folder && <EditableName value={folder.name} onSave={(name) => renameFolder(id, name)} />}
        onBack={() => goBack('#/folders')}
        right={
          folder && (
            <button
              onClick={async () => {
                const count = clips?.length ?? 0
                const sure = await askConfirm({
                  title: `ลบโฟลเดอร์ "${folder.name}"?`,
                  detail: `${count ? `${count} คลิปข้างในจะถูกลบด้วย ` : ''}หายจากทุกเครื่อง กู้คืนไม่ได้`,
                  action: 'ลบโฟลเดอร์',
                })
                if (!sure) return
                await deleteFolder(id)
                goBack('#/folders')
              }}
              aria-label="ลบโฟลเดอร์"
              title="ลบโฟลเดอร์"
              className="icon-btn -mr-2 text-neutral-400"
            >
              <Icon name="trash" />
            </button>
          )
        }
      />

      <main className="min-h-0 flex-1 overflow-y-auto px-4 md:px-6">
        {folder === null ? (
          <EmptyState title="ไม่เจอโฟลเดอร์นี้">อาจถูกลบไปแล้วจากอีกเครื่อง</EmptyState>
        ) : (
          <>
            {clips?.length > 0 && <AnalyzeAll clips={clips} />}
            <ClipList clips={clips} emptyText={<EmptyState title="โฟลเดอร์ว่าง">ย้ายคลิปมาใส่ได้จากปุ่มจุดสามจุดท้ายคลิป หรือนำเข้าไฟล์เสียงข้างล่าง</EmptyState>} />
            <div className="py-6">
              <ImportAudioButton folderId={id} label="นำเข้าไฟล์เสียงใส่โฟลเดอร์นี้" />
            </div>
          </>
        )}
      </main>
    </>
  )
}

// SPEC 3.5 "เลือกทั้งโฟลเดอร์ ให้แอปคำนวณ" — ทำเฉพาะคลิปที่ยังไม่มีผล ทีละคลิป
function AnalyzeAll({ clips }) {
  const [progress, setProgress] = useState(null)
  const [message, setMessage] = useState('')
  const missing = clips.filter((clip) => clip.status === 'done' && clip.bpm == null && clip.key == null).length

  async function run() {
    setMessage('')
    const { total, failures } = await analyzeMissing(clips, (done, all) => setProgress({ done, all }))
    setProgress(null)
    setMessage(
      failures.length
        ? `เสร็จ ${total - failures.length}/${total} คลิป (${failures.length} คลิปหาไม่ได้: ${failures[0].error.message})`
        : `หา BPM + Key ครบ ${total} คลิปแล้ว`,
    )
  }

  if (missing === 0 && !progress && !message) return null
  return (
    <div className="panel mb-1 flex min-h-14 items-center gap-3 px-4 py-2">
      {progress ? (
        <>
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-neutral-800">
            <div
              className="h-full rounded-full bg-neutral-100 transition-all"
              style={{ width: `${progress.all ? (progress.done / progress.all) * 100 : 0}%` }}
            />
          </div>
          <span className="text-sm tabular-nums text-neutral-400">
            {progress.done}/{progress.all}
          </span>
        </>
      ) : (
        <>
          <p className="flex-1 text-sm text-neutral-300">{message || `${missing} คลิปยังไม่มี BPM/Key`}</p>
          {missing > 0 && (
            <button onClick={run} className="btn btn-sm">
              หาทั้งโฟลเดอร์
            </button>
          )}
        </>
      )}
    </div>
  )
}
