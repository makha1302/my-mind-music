import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { getClipAudio } from '../lib/analysis'
import { shareAudioFile } from '../lib/audioFile'
import { deleteClip, getFoldersWithCounts, moveClipToFolder } from '../lib/ideas'
import { getProjectsForClip } from '../lib/projects'
import { navigate } from '../lib/useHashRoute'
import Sheet from './Sheet'

// เมนู ⋯ ของคลิป: ย้ายโฟลเดอร์ / แชร์-บันทึกไฟล์ / ดูว่าอยู่ในเพลงไหน / ลบ
const row = 'w-full rounded-lg bg-neutral-800 px-4 py-3 text-left active:bg-neutral-700 disabled:opacity-40'

export default function ClipMenuSheet({ clip, onClose }) {
  const [moving, setMoving] = useState(false)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const folders = useLiveQuery(getFoldersWithCounts)
  const projects = useLiveQuery(() => getProjectsForClip(clip.id), [clip.id])

  async function share() {
    setBusy(true)
    setMessage('')
    try {
      const result = await shareAudioFile(await getClipAudio(clip), clip)
      if (result === 'downloaded') setMessage('บันทึกไฟล์แล้ว (ดูในโฟลเดอร์ดาวน์โหลด)')
    } catch (error) {
      setMessage(error.message)
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!window.confirm(`ลบคลิป "${clip.name}"? ลบแล้วหายจากทุกเครื่อง กู้คืนไม่ได้`)) return
    await deleteClip(clip.id)
    onClose()
  }

  if (moving) {
    const targets = folders?.filter((folder) => folder.id !== clip.folderId) ?? []
    return (
      <Sheet title="ย้ายไปโฟลเดอร์..." onClose={onClose}>
        {targets.length === 0 && <p className="py-4 text-center text-neutral-500">ยังไม่มีโฟลเดอร์อื่น</p>}
        <ul className="-mx-4">
          {targets.map((folder) => (
            <li key={folder.id}>
              <button
                onClick={async () => {
                  await moveClipToFolder(clip.id, folder.id)
                  onClose()
                }}
                className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-neutral-800"
              >
                <span className="min-w-0 flex-1 truncate">📁 {folder.name}</span>
                <span className="text-sm text-neutral-500">{folder.clipCount} คลิป</span>
              </button>
            </li>
          ))}
        </ul>
      </Sheet>
    )
  }

  return (
    <Sheet title={clip.name} onClose={onClose}>
      <div className="flex flex-col gap-2">
        {projects?.length > 0 && (
          <div className="rounded-lg bg-neutral-950 p-3">
            <p className="mb-1 text-sm text-neutral-500">อยู่ในเพลง</p>
            {projects.map((project) => (
              <button
                key={project.id}
                onClick={() => {
                  onClose()
                  navigate(`#/project/${project.id}`)
                }}
                className="block w-full truncate py-1 text-left text-neutral-200 underline-offset-4 active:underline"
              >
                ✍️ {project.title}
              </button>
            ))}
          </div>
        )}
        <button onClick={() => setMoving(true)} disabled={clip.status !== 'done'} className={row}>
          📁 ย้ายไปโฟลเดอร์อื่น
        </button>
        <button onClick={share} disabled={busy || clip.status !== 'done'} className={row}>
          📤 {busy ? 'กำลังเตรียมไฟล์...' : 'แชร์ / บันทึกไฟล์เสียง'}
        </button>
        <p className="px-1 text-xs text-neutral-500">ใช้ส่งไฟล์ไปเว็บอื่นได้ เช่นเอาไปเทียบใน vocalremover.org</p>
        {message && <p className="px-1 text-sm text-amber-400">{message}</p>}
        <button onClick={remove} disabled={clip.status !== 'done'} className={`${row} text-red-400`}>
          🗑️ ลบคลิป
        </button>
      </div>
    </Sheet>
  )
}
