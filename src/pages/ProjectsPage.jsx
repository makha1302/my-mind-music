import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import PageHeader from '../components/PageHeader'
import { createProject, getDeletedProjects, getProjects, restoreProject } from '../lib/projects'
import { goBack, navigate } from '../lib/useHashRoute'

// ห้องแต่งเพลง: รายการเพลงทั้งหมด แก้ล่าสุดอยู่บน
export default function ProjectsPage() {
  const projects = useLiveQuery(getProjects)
  const deleted = useLiveQuery(getDeletedProjects)
  const [showTrash, setShowTrash] = useState(false)

  async function create() {
    const project = await createProject()
    navigate(`#/project/${project.id}`)
  }

  return (
    <>
      <PageHeader
        title="✍️ ห้องแต่งเพลง"
        onBack={() => goBack('#/')}
        right={
          <button onClick={() => navigate('#/chords')} className="rounded-full px-3 py-2 text-sm active:bg-neutral-800">
            🎸 หาชื่อคอร์ด
          </button>
        }
      />

      <main className="flex-1 overflow-y-auto px-4 pb-8">
        <button onClick={create} className="mt-2 w-full rounded-xl bg-red-600 py-4 font-semibold active:bg-red-700">
          + เพลงใหม่
        </button>

        {projects?.length === 0 && (
          <p className="mt-8 text-center text-neutral-500">ยังไม่มีเพลง กด "เพลงใหม่" เพื่อเริ่ม</p>
        )}

        <ul className="mt-4 divide-y divide-neutral-800">
          {projects?.map((project) => (
            <li key={project.id}>
              <button
                onClick={() => navigate(`#/project/${project.id}`)}
                className="flex w-full flex-col px-1 py-4 text-left active:bg-neutral-900"
              >
                <span className="truncate font-medium">{project.title}</span>
                <span className="text-sm text-neutral-500">
                  {[project.key, project.capo ? `capo ${project.capo}` : null, `แก้ล่าสุด ${new Date(project.updatedAt).toLocaleDateString('th-TH')}`]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </button>
            </li>
          ))}
        </ul>

        {/* ถังขยะ: เพลงที่ลบไปกู้คืนได้ */}
        {deleted?.length > 0 && (
          <div className="mt-8">
            <button onClick={() => setShowTrash((v) => !v)} className="text-sm text-neutral-500 underline underline-offset-4">
              🗑️ ถังขยะ ({deleted.length}) {showTrash ? '▴' : '▾'}
            </button>
            {showTrash && (
              <ul className="mt-2 divide-y divide-neutral-900">
                {deleted.map((project) => (
                  <li key={project.id} className="flex items-center gap-3 py-3">
                    <span className="min-w-0 flex-1 truncate text-neutral-400">{project.title}</span>
                    <button onClick={() => restoreProject(project.id)} className="rounded-full bg-neutral-800 px-3 py-1.5 text-sm">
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
