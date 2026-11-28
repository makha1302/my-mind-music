import { useState } from 'react'
import { STANDARD_CHORDS } from '../lib/music/chords'
import { voicingsForChordName } from '../lib/music/chordShapes'
import { playChord } from '../lib/music/chordSound'
import ChordBuilder from './ChordBuilder'
import ChordDiagram from './ChordDiagram'
import InstrumentToggle from './InstrumentToggle'
import PianoChordFinder from './PianoChordFinder'
import Sheet from './Sheet'

// แผ่นเพิ่ม/แก้คอร์ด: 2 แท็บตาม SPEC 4.3 + แท็บเปียโน (SPEC ฟีเจอร์ทีหลัง)
// 1. มาตรฐาน — แตะรูปท่าที่ต้องการ (แตะค้างไว้ไม่ต้อง แค่แตะ = เลือก, ปุ่ม ▶ = ฟังก่อน)
// 2. สร้างเอง — จิ้มบนคอกีตาร์
// 3. เปียโน — จิ้มโน้ตบนคีย์เปียโน แอปบอกชื่อ + หาท่ากีตาร์ให้
// initial = คอร์ดเดิมตอนกด "แก้" (เปิดแท็บสร้างเองให้เลย)
export default function ChordPickerSheet({ initial, capo = 0, onPick, onClose }) {
  const [tab, setTab] = useState(initial ? 'custom' : 'standard')
  // พิมพ์ชื่อคอร์ด → ได้ท่าเปิด + ท่าทาบทุกตำแหน่ง / ว่าง = โชว์คอร์ดมาตรฐานทั้งหมด
  const [query, setQuery] = useState('')
  const found = query.trim() ? voicingsForChordName(query) : null
  const list = found ?? STANDARD_CHORDS.map((chord) => ({ ...chord, label: null }))

  return (
    <Sheet title={initial ? 'แก้คอร์ด' : 'เพิ่มคอร์ด'} onClose={onClose}>
      <div className="mb-3 grid grid-cols-3 gap-2">
        {[
          ['standard', 'คอร์ดมาตรฐาน'],
          ['custom', 'สร้างเอง'],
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

      {tab === 'standard' && (
        <>
          <div className="mb-3 flex items-center gap-2">
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="พิมพ์ชื่อคอร์ด เช่น Bm7, F#m, Ebmaj7"
              autoCapitalize="off"
              className="w-full min-w-0 flex-1 rounded-lg bg-neutral-800 px-3 py-2 outline-none ring-1 ring-neutral-700 focus:ring-neutral-500"
            />
            <InstrumentToggle />
          </div>
          {found?.length === 0 && (
            <p className="py-4 text-center text-sm text-neutral-500">
              ไม่รู้จักชื่อคอร์ดนี้ หรือหาท่าที่จับได้ไม่เจอ ลองแท็บ "สร้างเอง" แล้วจิ้มท่าเอง
            </p>
          )}
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {list.map((chord) => (
              <div
                key={chord.name + chord.voicing.join()}
                className="flex flex-col items-center rounded-xl bg-neutral-950 p-2"
              >
                <button
                  onClick={() => onPick({ voicing: chord.voicing, chosenName: chord.name })}
                  className="flex w-full flex-col items-center"
                >
                  <span className="font-semibold">{chord.name}</span>
                  {chord.label && <span className="text-[10px] text-neutral-500">{chord.label}</span>}
                  <ChordDiagram voicing={chord.voicing} className="w-20" />
                </button>
                <button
                  onClick={() => playChord(chord.voicing, { capo })}
                  className="mt-1 rounded-full bg-neutral-800 px-3 py-0.5 text-xs"
                  aria-label={`ฟัง ${chord.name}`}
                >
                  ▶
                </button>
              </div>
            ))}
          </div>
        </>
      )}
      {tab === 'custom' && (
        <ChordBuilder initial={initial} capo={capo} onSave={onPick} saveLabel={initial ? 'บันทึก' : 'เพิ่มคอร์ดนี้'} />
      )}
      {tab === 'piano' && <PianoChordFinder capo={capo} onPick={onPick} />}
    </Sheet>
  )
}
