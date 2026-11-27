import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../lib/db'
import { formatDuration } from '../lib/format'
import { addSuggestedChords, getLinkedClipIds, getLinkedClips, setClipLinked } from '../lib/projects'
import ClipList from './ClipList'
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
      <button
        onClick={() => setPicking(true)}
        className="mb-2 rounded-full bg-red-600 px-4 py-2 text-sm font-medium active:bg-red-700"
      >
        + ผูกคลิปจากห้องไอเดีย
      </button>
      <ClipList
        clips={clips}
        emptyText="ยังไม่ได้ผูกคลิป เลือกว่าเพลงนี้เกิดจากไอเดียไหน"
        renderActions={(clip) => (
          <div className="flex shrink-0 flex-col items-end">
            <button onClick={() => applySuggested(clip)} className="rounded-full px-3 py-1.5 text-sm text-neutral-300 active:bg-neutral-800">
              ใช้คอร์ดแนะนำ
            </button>
            <button
              onClick={() => setClipLinked(projectId, clip.id, false)}
              className="rounded-full px-3 py-1.5 text-sm text-neutral-500 active:bg-neutral-800"
            >
              เลิกผูก
            </button>
          </div>
        )}
      />
      {message && <p className="mt-2 text-sm text-neutral-400">{message}</p>}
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
    if (byFolder.has('basket')) result.push({ id: 'basket', name: '🧺 ตะกร้า (ยังไม่เข้าโฟลเดอร์)', clips: byFolder.get('basket') })
    for (const folder of folders) {
      if (byFolder.has(folder.id)) result.push({ id: folder.id, name: `📁 ${folder.name}`, clips: byFolder.get(folder.id) })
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
      {groups?.length === 0 && <p className="py-6 text-center text-neutral-500">ยังไม่มีคลิปในห้องไอเดีย</p>}
      <ul className="-mx-4">
        {groups?.map((group) => {
          const count = group.clips.filter((clip) => linked?.has(clip.id)).length
          return (
            <li key={group.id}>
              <button onClick={() => toggleOpen(group.id)} className="flex w-full items-center gap-2 px-4 py-3 text-left active:bg-neutral-800">
                <span className="min-w-0 flex-1 truncate">{group.name}</span>
                <span className="text-sm text-neutral-500">
                  {count > 0 && `ผูก ${count} · `}
                  {group.clips.length} คลิป {open.has(group.id) ? '▴' : '▾'}
                </span>
              </button>
              {open.has(group.id) && (
                <ul className="bg-neutral-950">
                  {group.clips.map((clip) => {
                    const isLinked = linked?.has(clip.id)
                    return (
                      <li key={clip.id}>
                        <button
                          onClick={() => setClipLinked(projectId, clip.id, !isLinked)}
                          className="flex w-full items-center gap-3 px-6 py-3 text-left active:bg-neutral-800"
                        >
                          <span
                            className={`flex size-5 shrink-0 items-center justify-center rounded border ${isLinked ? 'border-red-500 bg-red-600' : 'border-neutral-600'}`}
                          >
                            {isLinked && '✓'}
                          </span>
                          <span className="min-w-0 flex-1 truncate">{clip.name}</span>
                          <span className="text-sm text-neutral-500">
                            {formatDuration(clip.duration)}
                            {clip.key ? ` · ${clip.key}` : ''}
                          </span>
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
