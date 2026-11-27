import { useState } from 'react'
import CapoPicker from '../components/CapoPicker'
import ChordBuilder from '../components/ChordBuilder'
import PageHeader from '../components/PageHeader'
import { goBack } from '../lib/useHashRoute'

// #/chords — เครื่องมือหาชื่อคอร์ดเฉยๆ ไม่ผูกกับโปรเจกต์
// ใช้ตอนเล่นกีตาร์แล้วเจอท่าที่ชอบแต่ไม่รู้ชื่อ (ปัญหาข้อ 3 ใน SPEC)
export default function ChordsPage() {
  const [capo, setCapo] = useState(0)
  return (
    <>
      <PageHeader title="🎸 หาชื่อคอร์ด" onBack={() => goBack('#/projects')} />
      <main className="flex-1 overflow-y-auto px-4 pb-8">
        <p className="mb-3 text-sm text-neutral-400">จิ้มบนคอกีตาร์ว่ากดช่องไหน (จิ้มหัวสาย = ไม่ดีด/สายเปิด)</p>
        <CapoPicker value={capo} onChange={setCapo} />
        <div className="mt-4">
          <ChordBuilder capo={capo} />
        </div>
      </main>
    </>
  )
}
