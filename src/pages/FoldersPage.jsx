import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import ClipList from '../components/ClipList'
import EmptyState from '../components/EmptyState'
import Icon from '../components/Icon'
import ImportAudioButton from '../components/ImportAudioButton'
import PageHeader from '../components/PageHeader'
import { formatDay } from '../lib/format'
import { getFoldersWithCounts, searchClips } from '../lib/ideas'
import { keyColor } from '../lib/music/keyColor'
import { navigate } from '../lib/useHashRoute'

// รายการโฟลเดอร์ทั้งหมด ใหม่สุดอยู่บน + ช่องค้นหา (ชื่อโฟลเดอร์ / ชื่อคลิป / Key / BPM)
export default function FoldersPage() {
  const [query, setQuery] = useState('')
  const searching = query.trim() !== ''
  const allFolders = useLiveQuery(getFoldersWithCounts)
  const foundClips = useLiveQuery(() => searchClips(query), [query])
  const folders = searching
    ? allFolders?.filter((folder) => folder.name.toLowerCase().includes(query.trim().toLowerCase()))
    : allFolders

  return (
    <>
      <PageHeader
        title="โฟลเดอร์"
        right={<ImportAudioButton label="นำเข้า" onDone={({ folderId }) => navigate(`#/folder/${folderId}`)} />}
      />

      <div className="relative mx-4 mb-3 md:mx-6 md:max-w-md">
        <Icon name="search" className="pointer-events-none absolute top-3 left-3 size-5 text-neutral-500" />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="ชื่อ, Key หรือ BPM"
          aria-label="ค้นหาโฟลเดอร์และคลิป"
          enterKeyHint="search"
          className="field pl-10"
        />
      </div>

      <main className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 md:px-6">
        {!searching && allFolders?.length === 0 && (
          <EmptyState title="ยังไม่มีโฟลเดอร์">
            อัดไอเดียในห้องไอเดีย แล้วกด "หมดไอเดีย" ทั้งตะกร้าจะมาอยู่ในโฟลเดอร์ใหม่ตรงนี้ หรือกด "นำเข้า" เอาไฟล์เสียงเก่ามาใส่
          </EmptyState>
        )}

        {searching && folders?.length > 0 && <h2 className="label pb-2">โฟลเดอร์</h2>}
        <ul className="grid gap-2 md:grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] md:gap-3">
          {folders?.map((folder) => (
            <li key={folder.id}>
              <button
                onClick={() => navigate(`#/folder/${folder.id}`)}
                className="panel flex w-full flex-col gap-3 p-4 text-left transition-colors active:bg-neutral-800"
              >
                <span className="flex w-full items-baseline gap-3">
                  <span className="min-w-0 flex-1 truncate font-medium">{folder.name}</span>
                  <span className="shrink-0 text-sm text-neutral-400">{formatDay(folder.createdAt)}</span>
                </span>
                <span className="flex w-full items-center justify-between gap-3">
                  <ClipBars clips={folder.clips} />
                  <span className="shrink-0 text-sm text-neutral-400">{folder.clipCount ? `${folder.clipCount} คลิป` : 'ว่าง'}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>

        {searching && (
          <section className="pt-5">
            <h2 className="label">คลิป</h2>
            <ClipList clips={foundClips} emptyText="ไม่เจอคลิปที่ตรงกับคำค้น" />
          </section>
        )}
      </main>
    </>
  )
}

const MAX_BARS = 24

// ข้างในโฟลเดอร์มีอะไรแบบมองแวบเดียว: คลิปละแท่ง ยาวตามความยาวคลิป สีตามคีย์ (เทา = ยังไม่รู้คีย์)
function ClipBars({ clips }) {
  return (
    <span aria-hidden="true" className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden">
      {clips.slice(0, MAX_BARS).map((clip) => (
        <span
          key={clip.id}
          className="h-2 shrink-0 rounded-full bg-neutral-600"
          style={{ width: Math.min(64, 8 + (clip.duration || 0) * 1.5), backgroundColor: keyColor(clip.key, { fill: true }) }}
        />
      ))}
    </span>
  )
}
