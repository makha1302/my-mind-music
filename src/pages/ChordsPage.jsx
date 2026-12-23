import { useState } from 'react'
import CapoPicker from '../components/CapoPicker'
import ChordBuilder from '../components/ChordBuilder'
import InstrumentToggle from '../components/InstrumentToggle'
import PageHeader from '../components/PageHeader'
import PianoChordFinder from '../components/PianoChordFinder'
import Segmented from '../components/Segmented'

// #/chords — เครื่องมือหาชื่อคอร์ดเฉยๆ ไม่ผูกกับโปรเจกต์
// ใช้ตอนเล่นกีตาร์แล้วเจอท่าที่ชอบแต่ไม่รู้ชื่อ (ปัญหาข้อ 3 ใน SPEC)
// แท็บเปียโน: จิ้มโน้ตบนคีย์เปียโน → ได้ชื่อคอร์ด + ท่ากีตาร์ที่จับได้จริง
export default function ChordsPage() {
  const [capo, setCapo] = useState(0)
  const [tab, setTab] = useState('guitar')
  return (
    <>
      <PageHeader title="หาชื่อคอร์ด" right={<InstrumentToggle />} />
      <main className="min-h-0 w-full max-w-2xl flex-1 overflow-y-auto px-4 pt-1 pb-8 md:px-6">
        <Segmented
          tabs
          label="หาจากอะไร"
          options={[
            ['guitar', 'จากคอกีตาร์'],
            ['piano', 'จากเปียโน'],
          ]}
          value={tab}
          onChange={setTab}
        />
        <p className="my-4 text-sm text-neutral-300">
          {tab === 'guitar'
            ? 'จิ้มบนคอกีตาร์ว่ากดช่องไหน (จิ้มหัวสาย = ไม่ดีด/สายเปิด)'
            : 'จิ้มโน้ตบนคีย์เปียโน แอปบอกชื่อคอร์ดและหาท่ากีตาร์ที่จับได้จริงให้'}
        </p>
        <CapoPicker value={capo} onChange={setCapo} />
        <div className="mt-4">{tab === 'guitar' ? <ChordBuilder capo={capo} /> : <PianoChordFinder capo={capo} />}</div>
      </main>
    </>
  )
}
