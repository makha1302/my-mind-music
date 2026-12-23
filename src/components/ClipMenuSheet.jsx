import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { getClipAudio } from '../lib/analysis'
import { shareAudioFile } from '../lib/audioFile'
import { askConfirm } from '../lib/confirm'
import { deleteClip, getFoldersWithCounts, moveClipToFolder } from '../lib/ideas'
import { getProjectsForClip } from '../lib/projects'
import { navigate } from '../lib/useHashRoute'
import Icon from './Icon'
import Sheet from './Sheet'

// เมนู ⋯ ของคลิป: ย้ายโฟลเดอร์ / แชร์-บันทึกไฟล์ / ดูว่าอยู่ในเพลงไหน / ลบ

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
    const sure = await askConfirm({ title: `ลบคลิป "${clip.name}"?`, detail: 'หายจากทุกเครื่อง กู้คืนไม่ได้', action: 'ลบคลิป' })
    if (!sure) return
    await deleteClip(clip.id)
    onClose()
  }

  if (moving) {
    const targets = folders?.filter((folder) => folder.id !== clip.folderId) ?? []
    return (
      <Sheet title="ย้ายไปโฟลเดอร์..." onClose={onClose}>
        {targets.length === 0 && <p className="py-4 text-center text-neutral-400">ยังไม่มีโฟลเดอร์อื่น</p>}
        <ul className="flex flex-col gap-2">
          {targets.map((folder) => (
            <li key={folder.id}>
              <button
                onClick={async () => {
                  await moveClipToFolder(clip.id, folder.id)
                  onClose()
                }}
                className="menu-row"
              >
                <Icon name="folder" className="size-5 text-neutral-400" />
                <span className="min-w-0 flex-1 truncate">{folder.name}</span>
                <span className="text-sm text-neutral-400">{folder.clipCount} คลิป</span>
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
          <div className="rounded-xl bg-neutral-950 px-4 py-3">
            <p className="label">อยู่ในเพลง</p>
            {projects.map((project) => (
              <button
                key={project.id}
                onClick={() => {
                  onClose()
                  navigate(`#/project/${project.id}`)
                }}
                className="flex min-h-11 w-full items-center gap-2 text-left font-medium"
              >
                <Icon name="song" className="size-5 text-neutral-400" />
                <span className="min-w-0 flex-1 truncate">{project.title}</span>
                <Icon name="right" className="size-4 text-neutral-500" />
              </button>
            ))}
          </div>
        )}
        <button onClick={() => setMoving(true)} disabled={clip.status !== 'done'} className="menu-row">
          <Icon name="folder" />
          ย้ายไปโฟลเดอร์อื่น
        </button>
        <button onClick={share} disabled={busy || clip.status !== 'done'} className="menu-row">
          <Icon name="share" />
          {busy ? 'กำลังเตรียมไฟล์...' : 'แชร์ / บันทึกไฟล์เสียง'}
        </button>
        <p className="px-1 text-xs text-neutral-400">ใช้ส่งไฟล์ไปเว็บอื่นได้ เช่นเอาไปเทียบใน vocalremover.org</p>
        {message && <p className="px-1 text-sm text-amber-400">{message}</p>}
        <button onClick={remove} disabled={clip.status !== 'done'} className="menu-row text-red-400">
          <Icon name="trash" />
          ลบคลิป
        </button>
      </div>
    </Sheet>
  )
}
