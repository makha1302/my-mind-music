import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { chordDisplayName } from '../lib/music/chords'
import { voicingToMidi } from '../lib/music/guitar'
import { playChord } from '../lib/music/chordSound'
import { addChord, deleteChord, getChords, moveChord, updateChord } from '../lib/projects'
import CapoPicker from './CapoPicker'
import ChordDiagram from './ChordDiagram'
import ChordPickerSheet from './ChordPickerSheet'
import PianoKeys from './PianoKeys'
import Sheet from './Sheet'

// ทางเดินคอร์ดของเพลง (SPEC 4.3)
// คอร์ดเรียงตามลำดับที่เล่น ทุกตัวมีรูปท่าจับ แตะคอร์ด = ฟังเสียง, ปุ่ม ⋯ = แก้/ย้าย/ลบ/capo เฉพาะตัว
// "เล่นทั้งหมด" = ไล่เล่นทีละคอร์ด ช่วยฟังว่าทางเดินคอร์ดเป็นยังไง
export default function ChordProgression({ project }) {
  const chords = useLiveQuery(() => getChords(project.id), [project.id])
  const [picker, setPicker] = useState(null) // { chord? } เปิดแผ่นเพิ่ม/แก้
  const [menuId, setMenuId] = useState(null)
  const [playingIndex, setPlayingIndex] = useState(null)
  const playTimer = useRef(null)
  const menuChord = chords?.find((chord) => chord.id === menuId)

  const capoOf = (chord) => chord.capoOverride ?? project.capo ?? 0

  // ออกจากหน้า/แท็บนี้ → หยุด "เล่นทั้งหมด" ไม่ให้คอร์ดดังต่อ
  useEffect(() => () => clearTimeout(playTimer.current), [])

  function playAll() {
    clearTimeout(playTimer.current)
    if (playingIndex != null) {
      setPlayingIndex(null)
      return
    }
    const step = (index) => {
      if (!chords || index >= chords.length) {
        setPlayingIndex(null)
        return
      }
      setPlayingIndex(index)
      playChord(chords[index].voicing, { capo: capoOf(chords[index]) })
      playTimer.current = setTimeout(() => step(index + 1), 1400)
    }
    step(0)
  }

  return (
    <section>
      <div className="mb-3 flex items-center gap-2">
        <button
          onClick={() => setPicker({})}
          className="rounded-full bg-red-600 px-4 py-2 text-sm font-medium active:bg-red-700"
        >
          + เพิ่มคอร์ด
        </button>
        {chords?.length > 1 && (
          <button onClick={playAll} className="rounded-full bg-neutral-800 px-4 py-2 text-sm active:bg-neutral-700">
            {playingIndex != null ? '■ หยุด' : '▶ เล่นทั้งหมด'}
          </button>
        )}
      </div>

      {chords?.length === 0 && <p className="py-6 text-center text-neutral-500">ยังไม่มีคอร์ด กด "เพิ่มคอร์ด"</p>}

      <ol className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-2">
        {chords?.map((chord, index) => {
          const capo = capoOf(chord)
          const { shape, sounding } = chordDisplayName(chord, capo)
          return (
            <li
              key={chord.id}
              className={`relative flex flex-col items-center rounded-xl p-2 ${playingIndex === index ? 'bg-red-950 ring-1 ring-red-500' : 'bg-neutral-900'}`}
            >
              <button onClick={() => playChord(chord.voicing, { capo })} className="flex w-full flex-col items-center" aria-label={`ฟัง ${shape}`}>
                <span className="text-xs text-neutral-500">{index + 1}</span>
                <span className="max-w-full truncate font-semibold">{shape}</span>
                {sounding && <span className="text-xs text-neutral-400">เสียงจริง {sounding}</span>}
                <ChordDiagram voicing={chord.voicing} className="mt-1 w-20" />
                {chord.capoOverride != null && <span className="text-[10px] text-amber-400">capo {chord.capoOverride} เฉพาะตัวนี้</span>}
              </button>
              <button
                onClick={() => setMenuId(chord.id)}
                className="absolute top-1 right-1 rounded-full px-2 text-neutral-400 active:bg-neutral-800"
                aria-label="ตัวเลือกคอร์ด"
              >
                ⋯
              </button>
            </li>
          )
        })}
      </ol>

      {picker && (
        <ChordPickerSheet
          initial={picker.chord}
          capo={project.capo ?? 0}
          onClose={() => setPicker(null)}
          onPick={async (value) => {
            if (picker.chord) await updateChord(picker.chord.id, value)
            else await addChord(project.id, value)
            setPicker(null)
          }}
        />
      )}

      {menuChord && (
        <Sheet title={chordDisplayName(menuChord, capoOf(menuChord)).shape} onClose={() => setMenuId(null)}>
          <div className="flex flex-col gap-2">
            <PianoKeys notes={voicingToMidi(menuChord.voicing, capoOf(menuChord))} className="mb-1 w-full" />
            <button
              onClick={() => {
                setMenuId(null)
                setPicker({ chord: menuChord })
              }}
              className="rounded-lg bg-neutral-800 py-3"
            >
              แก้ท่าจับ / เลือกชื่อ
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => moveChord(project.id, menuChord.id, -1)} className="rounded-lg bg-neutral-800 py-3">
                ← ย้ายไปก่อนหน้า
              </button>
              <button onClick={() => moveChord(project.id, menuChord.id, 1)} className="rounded-lg bg-neutral-800 py-3">
                ย้ายไปถัดไป →
              </button>
            </div>
            <div className="rounded-lg bg-neutral-950 p-3">
              <p className="mb-2 text-sm text-neutral-400">
                capo เฉพาะคอร์ดนี้ {menuChord.capoOverride == null ? `(ตอนนี้ใช้ของเพลง: ${project.capo || 'ไม่มี'})` : ''}
              </p>
              <CapoPicker value={capoOf(menuChord)} onChange={(capo) => updateChord(menuChord.id, { capoOverride: capo })} />
              {menuChord.capoOverride != null && (
                <button
                  onClick={() => updateChord(menuChord.id, { capoOverride: null })}
                  className="mt-2 text-sm text-neutral-400 underline underline-offset-4"
                >
                  กลับไปใช้ capo ของเพลง
                </button>
              )}
            </div>
            <button
              onClick={() => {
                deleteChord(menuChord.id)
                setMenuId(null)
              }}
              className="rounded-lg bg-neutral-800 py-3 text-red-400"
            >
              ลบคอร์ดนี้
            </button>
          </div>
        </Sheet>
      )}
    </section>
  )
}
