import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import ClipList from '../components/ClipList'
import ImportAudioButton from '../components/ImportAudioButton'
import PageHeader from '../components/PageHeader'
import { getFoldersWithCounts, searchClips } from '../lib/ideas'
import { goBack, navigate } from '../lib/useHashRoute'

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
        title="📁 โฟลเดอร์"
        onBack={() => goBack('#/')}
        right={<ImportAudioButton label="นำเข้า" onDone={({ folderId }) => navigate(`#/folder/${folderId}`)} />}
      />

      <div className="px-4 pb-2">
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="ค้นหาโฟลเดอร์ / คลิป / Key / BPM"
          enterKeyHint="search"
          className="w-full rounded-lg bg-neutral-900 px-3 py-2 outline-none ring-1 ring-neutral-800 focus:ring-neutral-600"
        />
      </div>

      <main className="flex-1 overflow-y-auto">
        {!searching && allFolders?.length === 0 && (
          <p className="mt-8 px-4 text-center text-neutral-500">ยังไม่มีโฟลเดอร์ กด "หมดไอเดีย" ในตะกร้าเพื่อสร้าง</p>
        )}

        {searching && folders?.length > 0 && <p className="px-4 pt-2 text-sm text-neutral-500">โฟลเดอร์</p>}
        <ul className="divide-y divide-neutral-800">
          {folders?.map((folder) => (
            <li key={folder.id}>
              <button
                onClick={() => navigate(`#/folder/${folder.id}`)}
                className="flex w-full items-center gap-3 px-4 py-4 text-left active:bg-neutral-900"
              >
                <span className="min-w-0 flex-1 truncate">{folder.name}</span>
                <span className="text-sm text-neutral-500">{folder.clipCount} คลิป</span>
              </button>
            </li>
          ))}
        </ul>

        {searching && (
          <div className="px-4 pt-4">
            <p className="text-sm text-neutral-500">คลิป</p>
            <ClipList clips={foundClips} emptyText="ไม่เจอคลิปที่ตรงกับคำค้น" />
          </div>
        )}
      </main>
    </>
  )
}
