import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { fileBasket, getFoldersWithCounts } from '../lib/ideas'
import Icon from './Icon'
import Sheet from './Sheet'

// แผ่นตอนกด "หมดไอเดีย"
// เลือกได้ว่าจะย้ายทั้งตะกร้าไปโฟลเดอร์ใหม่ หรือโฟลเดอร์เดิม (ไอเดียต่อยอดของเพลงเดิม)
export default function EndIdeaSheet({ clipCount, onClose }) {
  const folders = useLiveQuery(getFoldersWithCounts)
  const [newName, setNewName] = useState('')
  // กันกดซ้ำระหว่างกำลังย้าย
  const [busy, setBusy] = useState(false)

  async function moveTo(target) {
    setBusy(true)
    await fileBasket(target)
    onClose()
  }

  return (
    <Sheet title={`เก็บ ${clipCount} คลิปเข้าโฟลเดอร์`} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          moveTo({ newFolderName: newName })
        }}
        className="flex gap-2"
      >
        <input
          value={newName}
          onChange={(event) => setNewName(event.target.value)}
          placeholder="ชื่อโฟลเดอร์ใหม่ (เว้นว่างได้)"
          aria-label="ชื่อโฟลเดอร์ใหม่"
          enterKeyHint="done"
          className="field flex-1"
        />
        <button disabled={busy} className="btn btn-primary shrink-0">
          สร้างใหม่
        </button>
      </form>

      {folders?.length > 0 && (
        <>
          <p className="label mt-5 mb-2">หรือเพิ่มเข้าโฟลเดอร์เดิม</p>
          <ul className="flex flex-col gap-2">
            {folders.map((folder) => (
              <li key={folder.id}>
                <button disabled={busy} onClick={() => moveTo({ folderId: folder.id })} className="menu-row">
                  <Icon name="folder" className="size-5 text-neutral-400" />
                  <span className="min-w-0 flex-1 truncate">{folder.name}</span>
                  <span className="text-sm text-neutral-400">{folder.clipCount} คลิป</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Sheet>
  )
}
