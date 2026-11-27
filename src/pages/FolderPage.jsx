import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import ClipList from '../components/ClipList'
import EditableName from '../components/EditableName'
import ImportAudioButton from '../components/ImportAudioButton'
import PageHeader from '../components/PageHeader'
import { analyzeMissing } from '../lib/analysis'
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
                if (!window.confirm(`ลบโฟลเดอร์ "${folder.name}" พร้อม ${count} คลิปข้างใน? ลบแล้วหายจากทุกเครื่อง กู้คืนไม่ได้`)) return
                await deleteFolder(id)
                goBack('#/folders')
              }}
              className="rounded-full px-3 py-2 text-sm text-neutral-400 active:bg-neutral-800"
            >
              ลบโฟลเดอร์
            </button>
          )
        }
      />

      <main className="flex-1 overflow-y-auto px-4">
        {folder === null ? (
          <p className="mt-8 text-center text-neutral-500">ไม่เจอโฟลเดอร์นี้</p>
        ) : (
          <>
            {clips?.length > 0 && <AnalyzeAll clips={clips} />}
            <ClipList clips={clips} emptyText="โฟลเดอร์นี้ยังไม่มีคลิป" />
            <div className="py-6">
              <ImportAudioButton folderId={id} label="นำเข้าไฟล์เสียงเข้าโฟลเดอร์นี้" />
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
    <div className="mb-1 flex items-center gap-3 py-2">
      {progress ? (
        <>
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-neutral-800">
            <div
              className="h-full bg-red-600 transition-all"
              style={{ width: `${progress.all ? (progress.done / progress.all) * 100 : 0}%` }}
            />
          </div>
          <span className="text-sm tabular-nums text-neutral-400">
            {progress.done}/{progress.all}
          </span>
        </>
      ) : (
        <>
          <p className="flex-1 text-sm text-neutral-400">{message || `${missing} คลิปยังไม่มี BPM/Key`}</p>
          {missing > 0 && (
            <button onClick={run} className="rounded-full bg-neutral-800 px-4 py-2 text-sm font-medium active:bg-neutral-700">
              หา BPM + Key ทั้งโฟลเดอร์
            </button>
          )}
        </>
      )}
    </div>
  )
}
