import { useState } from 'react'
import CapoPicker from '../components/CapoPicker'
import ChordBuilder from '../components/ChordBuilder'
import InstrumentToggle from '../components/InstrumentToggle'
import PageHeader from '../components/PageHeader'
import PianoChordFinder from '../components/PianoChordFinder'
import { goBack } from '../lib/useHashRoute'

// #/chords — เครื่องมือหาชื่อคอร์ดเฉยๆ ไม่ผูกกับโปรเจกต์
// ใช้ตอนเล่นกีตาร์แล้วเจอท่าที่ชอบแต่ไม่รู้ชื่อ (ปัญหาข้อ 3 ใน SPEC)
// แท็บเปียโน: จิ้มโน้ตบนคีย์เปียโน → ได้ชื่อคอร์ด + ท่ากีตาร์ที่จับได้จริง
export default function ChordsPage() {
  const [capo, setCapo] = useState(0)
  const [tab, setTab] = useState('guitar')
  return (
    <>
      <PageHeader title="🎸 หาชื่อคอร์ด" onBack={() => goBack('#/projects')} />
      <main className="flex-1 overflow-y-auto px-4 pb-8">
        <div className="mb-3 flex items-center gap-2">
          <div className="grid flex-1 grid-cols-2 gap-2">
            {[
              ['guitar', 'จากคอกีตาร์'],
              ['piano', 'จากเปียโน'],
            ].map(([value, label]) => (
              <button
                key={value}
                onClick={() => setTab(value)}
                className={`rounded-lg py-2 text-sm ${tab === value ? 'bg-neutral-100 text-neutral-900' : 'bg-neutral-800'}`}
              >
                {label}
              </button>
            ))}
          </div>
          <InstrumentToggle />
        </div>
        <p className="mb-3 text-sm text-neutral-400">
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
