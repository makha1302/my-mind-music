import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import ClipList from '../components/ClipList'
import EmptyState from '../components/EmptyState'
import EndIdeaSheet from '../components/EndIdeaSheet'
import PageHeader from '../components/PageHeader'
import RecordButton from '../components/RecordButton'
import { getBasketClips, getOtherDeviceBasketClips } from '../lib/ideas'

// หน้าแรก: ตะกร้า + ปุ่มอัด + ปุ่มหมดไอเดีย
// มือถือ = ปุ่มอัดล่างจอ, ไอแพด/คอม = รายการซ้าย แท่นอัดขวา
export default function BasketPage() {
  const clips = useLiveQuery(getBasketClips)
  const otherClips = useLiveQuery(getOtherDeviceBasketClips)
  const [sheetOpen, setSheetOpen] = useState(false)

  // ดูจาก DB เลยว่ามีคลิปกำลังอัดอยู่ไหม ไม่ต้องส่ง state ข้ามคอมโพเนนต์
  const isRecording = clips?.some((clip) => clip.status === 'recording')
  const doneCount = clips?.filter((clip) => clip.status === 'done').length ?? 0

  return (
    <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <PageHeader
          title="ห้องไอเดีย"
          right={doneCount > 0 && <span className="text-sm text-neutral-400">{doneCount} คลิปในตะกร้า</span>}
        />
        <main className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 md:px-6">
          <ClipList
            clips={clips}
            emptyText={<EmptyState title="ฮัมอะไรสักหน่อย">กดปุ่มแดงแล้วร้องได้เลย คลิปที่อัดรอบนี้จะมากองรวมกันตรงนี้</EmptyState>}
          />

          {/* ตะกร้าของเครื่องอื่นที่ยังไม่กดหมดไอเดีย ฟังได้ แต่เครื่องนี้ไม่ย้ายให้ */}
          {otherClips?.length > 0 && (
            <section className="mt-8">
              <h2 className="label">จากเครื่องอื่น / ยังไม่มีโฟลเดอร์</h2>
              <ClipList clips={otherClips} />
            </section>
          )}
        </main>
      </div>

      <footer className="shrink-0 border-t border-neutral-800 px-4 py-4 md:flex md:w-72 md:items-center md:border-t-0 md:border-l md:px-6 lg:w-96">
        <RecordButton
          hotkey
          side={
            doneCount > 0 && (
              <button onClick={() => setSheetOpen(true)} disabled={isRecording} className="btn">
                หมดไอเดีย
              </button>
            )
          }
        />
      </footer>

      {sheetOpen && <EndIdeaSheet clipCount={doneCount} onClose={() => setSheetOpen(false)} />}
    </div>
  )
}
