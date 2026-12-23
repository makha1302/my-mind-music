import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../lib/db'
import { formatDuration } from '../lib/format'
import { addSuggestedChords, getLinkedClipIds, getLinkedClips, setClipLinked } from '../lib/projects'
import ClipList from './ClipList'
import EmptyState from './EmptyState'
import Icon from './Icon'
import KeyChip from './KeyChip'
import Sheet from './Sheet'

// คลิปจากห้องไอเดียที่ผูกกับเพลงนี้ (SPEC 4.5) กดฟังได้จากหน้าโปรเจกต์
export default function LinkedIdeas({ projectId }) {
  const clips = useLiveQuery(() => getLinkedClips(projectId), [projectId])
  const [picking, setPicking] = useState(false)
  const [message, setMessage] = useState('')

  async function applySuggested(clip) {
    const added = await addSuggestedChords(projectId, clip)
    setMessage(
      added
        ? `ใส่ ${added} คอร์ดจาก "${clip.name}" ต่อท้ายทางเดินคอร์ดแล้ว (ดูที่แท็บคอร์ด)`
        : `"${clip.name}" ยังไม่มีทำนอง/Key ให้แนะนำ — แตะ "หา BPM/Key" ใต้ชื่อคลิปก่อน`,
    )
  }

  return (
    <section>
      <button onClick={() => setPicking(true)} className="btn btn-primary">
        <Icon name="link" />
        ผูกคลิปจากห้องไอเดีย
      </button>
      <ClipList
        clips={clips}
        emptyText={<EmptyState title="เพลงนี้มาจากไอเดียไหน">ผูกคลิปที่ฮัมไว้ จะได้กดฟังต้นฉบับจากหน้านี้ และเอาคอร์ดที่แอปแนะนำมาใช้ได้</EmptyState>}
        renderActions={(clip) => (
          <div className="flex shrink-0 flex-col items-stretch gap-1">
            <button onClick={() => applySuggested(clip)} className="btn btn-sm">
              ใช้คอร์ดแนะนำ
            </button>
            <button onClick={() => setClipLinked(projectId, clip.id, false)} className="min-h-9 rounded-[10px] text-sm text-neutral-400 active:bg-neutral-800">
              เลิกผูก
            </button>
          </div>
        )}
      />
      {message && (
        <p role="status" className="panel mt-3 p-4 text-sm text-neutral-300">
          {message}
        </p>
      )}
      {picking && <LinkClipsSheet projectId={projectId} onClose={() => setPicking(false)} />}
    </section>
  )
}

// เลือกคลิปจากทุกโฟลเดอร์ (และตะกร้า) แตะแถว = ผูก/เลิกผูก
function LinkClipsSheet({ projectId, onClose }) {
  const linked = useLiveQuery(() => getLinkedClipIds(projectId), [projectId])
  const groups = useLiveQuery(async () => {
    const [folders, clips] = await Promise.all([
      db.folders.orderBy('createdAt').reverse().toArray(),
      db.clips.where('status').equals('done').reverse().sortBy('createdAt'),
    ])
    const byFolder = new Map()
    for (const clip of clips) {
      const key = clip.folderId ?? 'basket'
      if (!byFolder.has(key)) byFolder.set(key, [])
      byFolder.get(key).push(clip)
    }
    const result = []
    if (byFolder.has('basket')) result.push({ id: 'basket', name: 'ตะกร้า (ยังไม่เข้าโฟลเดอร์)', clips: byFolder.get('basket') })
    for (const folder of folders) {
      if (byFolder.has(folder.id)) result.push({ id: folder.id, name: folder.name, clips: byFolder.get(folder.id) })
    }
    return result
  })
  const [open, setOpen] = useState(() => new Set())

  const toggleOpen = (id) =>
    setOpen((previous) => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  return (
    <Sheet title="ผูกคลิปกับเพลงนี้" onClose={onClose}>
      {groups?.length === 0 && <p className="py-6 text-center text-neutral-400">ยังไม่มีคลิปในห้องไอเดีย</p>}
      <ul className="flex flex-col gap-2">
        {groups?.map((group) => {
          const count = group.clips.filter((clip) => linked?.has(clip.id)).length
          return (
            <li key={group.id} className="overflow-hidden rounded-[10px]">
              <button onClick={() => toggleOpen(group.id)} aria-expanded={open.has(group.id)} className="menu-row rounded-none">
                <Icon name="folder" className="size-5 text-neutral-400" />
                <span className="min-w-0 flex-1 truncate">{group.name}</span>
                <span className="text-sm text-neutral-400">
                  {count > 0 && `ผูก ${count} จาก `}
                  {group.clips.length} คลิป
                </span>
                <Icon name="down" className={`size-4 text-neutral-400 transition-transform ${open.has(group.id) ? 'rotate-180' : ''}`} />
              </button>
              {open.has(group.id) && (
                <ul className="bg-neutral-950">
                  {group.clips.map((clip) => {
                    const isLinked = linked?.has(clip.id)
                    return (
                      <li key={clip.id}>
                        <button
                          onClick={() => setClipLinked(projectId, clip.id, !isLinked)}
                          aria-pressed={Boolean(isLinked)}
                          className="flex min-h-12 w-full items-center gap-3 px-4 text-left active:bg-neutral-800"
                        >
                          <span
                            className={`flex size-5 shrink-0 items-center justify-center rounded-md border-2 ${isLinked ? 'border-neutral-100 bg-neutral-100 text-neutral-950' : 'border-neutral-600'}`}
                          >
                            {isLinked && <Icon name="check" className="size-4" />}
                          </span>
                          <span className="min-w-0 flex-1 truncate">{clip.name}</span>
                          <KeyChip value={clip.key} />
                          <span className="text-sm text-neutral-400 tabular-nums">{formatDuration(clip.duration)}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </li>
          )
        })}
      </ul>
    </Sheet>
  )
}
