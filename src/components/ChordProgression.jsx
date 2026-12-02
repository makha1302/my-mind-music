import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { chordDisplayName } from '../lib/music/chords'
import { voicingToMidi } from '../lib/music/guitar'
import { playChord } from '../lib/music/chordSound'
import { addChord, deleteChord, getChords, moveChord, reorderChords, updateChord } from '../lib/projects'
import CapoPicker from './CapoPicker'
import ChordDiagram from './ChordDiagram'
import ChordPickerSheet from './ChordPickerSheet'
import InstrumentToggle from './InstrumentToggle'
import PianoKeys from './PianoKeys'
import Sheet from './Sheet'

// ทางเดินคอร์ดของเพลง (SPEC 4.3)
// คอร์ดเรียงตามลำดับที่เล่น ทุกตัวมีรูปท่าจับ แตะคอร์ด = ฟังเสียง, ปุ่ม ⋯ = แก้/ย้าย/ลบ/capo เฉพาะตัว
// ลากที่จับ ⠿ = ย้ายลำดับ (ใช้ pointer events เอง เพราะลากวางแบบ HTML ใช้กับนิ้วบนไอแพดไม่ได้)
// "เล่นทั้งหมด" = ไล่เล่นทีละคอร์ด ช่วยฟังว่าทางเดินคอร์ดเป็นยังไง / "คัดลอก" = ได้ข้อความ Am → F → C → G
export default function ChordProgression({ project }) {
  const chords = useLiveQuery(() => getChords(project.id), [project.id])
  const [picker, setPicker] = useState(null) // { chord? } เปิดแผ่นเพิ่ม/แก้
  const [menuId, setMenuId] = useState(null)
  const [playingIndex, setPlayingIndex] = useState(null)
  const playTimer = useRef(null)
  const menuChord = chords?.find((chord) => chord.id === menuId)
  // ลากวาง: { id, pointerId, over } over = ตำแหน่งที่จะวาง
  const [drag, setDrag] = useState(null)
  const cardRefs = useRef(new Map())
  const [copied, setCopied] = useState(null) // null | 'ok' | 'fail'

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

  // หาว่านิ้วอยู่เหนือการ์ดลำดับไหน (การ์ดที่จุดกึ่งกลางใกล้นิ้วที่สุด)
  function indexAt(x, y) {
    let best = 0
    let bestDistance = Infinity
    chords.forEach((chord, index) => {
      const rect = cardRefs.current.get(chord.id)?.getBoundingClientRect()
      if (!rect) return
      const distance = Math.hypot(rect.left + rect.width / 2 - x, rect.top + rect.height / 2 - y)
      if (distance < bestDistance) {
        bestDistance = distance
        best = index
      }
    })
    return best
  }

  function startDrag(event, chord, index) {
    event.preventDefault()
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // ไม่เป็นไร
    }
    setDrag({ id: chord.id, pointerId: event.pointerId, over: index })
  }

  function moveDrag(event) {
    if (!drag || event.pointerId !== drag.pointerId) return
    const over = indexAt(event.clientX, event.clientY)
    if (over !== drag.over) setDrag({ ...drag, over })
  }

  function endDrag(event) {
    if (!drag || event.pointerId !== drag.pointerId) return
    const ids = chords.map((chord) => chord.id)
    const from = ids.indexOf(drag.id)
    setDrag(null)
    if (from < 0 || from === drag.over) return
    ids.splice(from, 1)
    ids.splice(drag.over, 0, drag.id)
    reorderChords(ids)
  }

  async function copyText() {
    const names = chords.map((chord) => chordDisplayName(chord, capoOf(chord)).shape)
    const capo = project.capo ? `capo ${project.capo}: ` : ''
    try {
      await navigator.clipboard.writeText(capo + names.join(' → '))
      setCopied('ok')
    } catch {
      // บางเบราว์เซอร์ไม่ให้คัดลอก → บอกให้รู้ ไม่เงียบไปเฉยๆ
      setCopied('fail')
    }
    setTimeout(() => setCopied(null), 1500)
  }

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center gap-2">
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
        {chords?.length > 0 && (
          <button onClick={copyText} className="rounded-full bg-neutral-800 px-4 py-2 text-sm active:bg-neutral-700">
            {copied === 'ok' ? 'คัดลอกแล้ว ✓' : copied === 'fail' ? 'คัดลอกไม่ได้ ✗' : 'คัดลอก'}
          </button>
        )}
        {chords?.length > 0 && <InstrumentToggle className="ml-auto" />}
      </div>

      {chords?.length === 0 && <p className="py-6 text-center text-neutral-500">ยังไม่มีคอร์ด กด "เพิ่มคอร์ด"</p>}

      <ol className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-2">
        {chords?.map((chord, index) => {
          const capo = capoOf(chord)
          const { shape, sounding } = chordDisplayName(chord, capo)
          const dragging = drag?.id === chord.id
          const dropHere = drag && !dragging && drag.over === index
          return (
            <li
              key={chord.id}
              ref={(element) => {
                if (element) cardRefs.current.set(chord.id, element)
                else cardRefs.current.delete(chord.id)
              }}
              className={`relative flex flex-col items-center rounded-xl p-2 ${playingIndex === index ? 'bg-red-950 ring-1 ring-red-500' : 'bg-neutral-900'} ${dragging ? 'opacity-40' : ''} ${dropHere ? 'ring-2 ring-neutral-100' : ''}`}
            >
              <button
                onPointerDown={(event) => startDrag(event, chord, index)}
                onPointerMove={moveDrag}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                style={{ touchAction: 'none' }}
                className="absolute top-1 left-1 cursor-grab rounded px-1.5 text-neutral-500 active:bg-neutral-800"
                aria-label="ลากเพื่อย้ายลำดับ"
              >
                ⠿
              </button>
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
