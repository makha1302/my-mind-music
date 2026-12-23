import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import EmptyState from '../components/EmptyState'
import Icon from '../components/Icon'
import KeyChip from '../components/KeyChip'
import PageHeader from '../components/PageHeader'
import PagePreview from '../components/PagePreview'
import { formatDay } from '../lib/format'
import { chordDisplayName } from '../lib/music/chords'
import { createProject, getDeletedProjects, getProjectsWithChords, restoreProject } from '../lib/projects'
import { navigate } from '../lib/useHashRoute'

// ห้องแต่งเพลง: เพลงทั้งหมดเป็นการ์ดกระดาษ แก้ล่าสุดอยู่ก่อน
export default function ProjectsPage() {
  const projects = useLiveQuery(getProjectsWithChords)
  const deleted = useLiveQuery(getDeletedProjects)
  const [showTrash, setShowTrash] = useState(false)

  async function create() {
    const project = await createProject()
    navigate(`#/project/${project.id}`)
  }

  const newSong = (
    <button onClick={create} className="btn btn-primary">
      <Icon name="plus" />
      เพลงใหม่
    </button>
  )

  return (
    <>
      <PageHeader title="ห้องแต่งเพลง" right={projects?.length > 0 && newSong} />

      <main className="min-h-0 flex-1 overflow-y-auto px-4 pt-1 pb-8 md:px-6">
        {projects?.length === 0 && (
          <EmptyState title="ยังไม่มีเพลง" action={newSong}>
            เพลงหนึ่งมีเนื้อที่เขียนด้วยมือ คอร์ด เสียงร้อง และคลิปไอเดียที่เป็นต้นทาง อยู่รวมในหน้าเดียว
          </EmptyState>
        )}

        <ul className="grid grid-cols-2 gap-3 md:grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] md:gap-4">
          {projects?.map((project) => (
            <li key={project.id}>
              <button
                onClick={() => navigate(`#/project/${project.id}`)}
                className="panel flex h-full w-full flex-col overflow-hidden text-left transition-colors active:bg-neutral-800"
              >
                <PagePreview handwriting={project.handwriting} notes={project.notesText} className="aspect-[4/3] border-b border-neutral-950" />
                <span className="flex w-full flex-1 flex-col gap-1 p-3">
                  <span className="line-clamp-2 font-display leading-snug font-semibold break-words">{project.title}</span>
                  {project.chords.length > 0 && (
                    <span className="w-full truncate text-sm text-neutral-300">{project.chords.map((chord) => chordDisplayName(chord).shape).join('\u2002')}</span>
                  )}
                  <span className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 pt-1 text-sm text-neutral-400">
                    <KeyChip value={project.key} />
                    {project.bpm && <span className="tabular-nums">{Math.round(project.bpm)} BPM</span>}
                    {project.capo > 0 && <span>capo {project.capo}</span>}
                    <span>{formatDay(project.updatedAt)}</span>
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>

        {/* ถังขยะ: เพลงที่ลบไปกู้คืนได้ */}
        {deleted?.length > 0 && (
          <div className="mt-8 max-w-xl">
            <button onClick={() => setShowTrash((v) => !v)} aria-expanded={showTrash} className="flex min-h-11 items-center gap-2 text-sm text-neutral-400">
              <Icon name="trash" className="size-4" />
              ถังขยะ ({deleted.length})
              <Icon name="down" className={`size-4 transition-transform ${showTrash ? 'rotate-180' : ''}`} />
            </button>
            {showTrash && (
              <ul className="divide-y divide-neutral-800">
                {deleted.map((project) => (
                  <li key={project.id} className="flex items-center gap-3 py-2">
                    <span className="min-w-0 flex-1 truncate text-neutral-300">{project.title}</span>
                    <button onClick={() => restoreProject(project.id)} className="btn btn-sm">
                      กู้คืน
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </main>
    </>
  )
}
