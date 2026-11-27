import { useState } from 'react'
import { chordNamesForVoicing } from '../lib/music/chords'
import { transposeChordName } from '../lib/music/chordNames'
import { playChord, playNote } from '../lib/music/chordSound'
import { formatVoicing, MAX_FRET, parseVoicing, TUNING, voicingToMidi } from '../lib/music/guitar'
import { noteName } from '../lib/music/notes'
import ChordDiagram from './ChordDiagram'
import PianoKeys from './PianoKeys'

const EMPTY = [-1, -1, -1, -1, -1, -1]
const WINDOW = 5
const chip = 'rounded-full px-3 py-1.5 text-sm'

// สร้างคอร์ดเอง (SPEC 4.3 ทางที่ 2): จิ้มบนรูปคอกีตาร์ว่าแต่ละสายกดช่องไหน
// - จิ้มช่อง = กดช่องนั้น (จิ้มซ้ำ = กลับเป็นสายเปิด)
// - จิ้มบนหัวสาย = สลับ ไม่ดีด (X) ↔ สายเปิด (O)
// - แอปหาชื่อที่เป็นไปได้ทั้งหมดให้ ผู้ใช้กดเลือกชื่อเอง (ปกติโชว์ชื่อเดียว กด "ดูทั้งหมด")
// initial = { voicing, chosenName } ตอนแก้คอร์ดเดิม, capo = โชว์ชื่อเสียงจริงด้วย
// onSave ไม่ส่งมา = ใช้เป็นเครื่องมือหาชื่อคอร์ดเฉยๆ (หน้า #/chords)
export default function ChordBuilder({ initial, capo = 0, onSave, saveLabel = 'ใช้คอร์ดนี้' }) {
  const [voicing, setVoicing] = useState(initial?.voicing ?? EMPTY)
  const [chosenName, setChosenName] = useState(initial?.chosenName ?? null)
  const [startFret, setStartFret] = useState(() => {
    const pressed = (initial?.voicing ?? []).filter((fret) => fret > 0)
    const highest = Math.max(0, ...pressed)
    return highest <= WINDOW - 1 ? 1 : Math.min(...pressed)
  })
  const [showAll, setShowAll] = useState(false)
  const [typed, setTyped] = useState('')

  const names = chordNamesForVoicing(voicing)
  // ชื่อที่เลือกไว้ใช้ไม่ได้แล้วถ้าเปลี่ยนท่า (โน้ตไม่ตรงกับชื่อ) → กลับไปใช้อันดับ 1
  const selected = names.find((n) => n.name === chosenName)?.name ?? names[0]?.name ?? null

  function update(next) {
    setVoicing(next)
    setChosenName(null)
  }

  function tapFret(string, fret) {
    const next = [...voicing]
    next[string] = voicing[string] === fret ? 0 : fret
    update(next)
    if (next[string] >= 0) playNote(TUNING[string] + next[string] + capo)
  }

  function tapTop(string) {
    const next = [...voicing]
    next[string] = voicing[string] === -1 ? 0 : -1
    update(next)
    if (next[string] === 0) playNote(TUNING[string] + capo)
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <div className="flex flex-col items-center">
          <ChordDiagram
            voicing={voicing}
            startFret={startFret}
            frets={WINDOW}
            onTapFret={tapFret}
            onTapTop={tapTop}
            className="w-44 select-none"
          />
          {/* ชื่อโน้ตใต้แต่ละสาย */}
          <div className="grid w-44 grid-cols-[16px_repeat(6,1fr)] text-center text-[10px] text-neutral-500">
            <span />
            {voicing.map((fret, string) => (
              <span key={string}>{fret < 0 ? '' : noteName(TUNING[string] + fret + capo)}</span>
            ))}
          </div>
          <div className="mt-2 flex items-center gap-2">
            <button
              onClick={() => setStartFret((f) => Math.max(1, f - 1))}
              disabled={startFret === 1}
              className={`${chip} bg-neutral-800 disabled:opacity-30`}
              aria-label="เลื่อนขึ้นไปทางหัวกีตาร์"
            >
              ▲
            </button>
            <span className="w-14 text-center text-sm text-neutral-400">ช่อง {startFret}</span>
            <button
              onClick={() => setStartFret((f) => Math.min(MAX_FRET - WINDOW + 1, f + 1))}
              className={`${chip} bg-neutral-800`}
              aria-label="เลื่อนลงไปทางตัวกีตาร์"
            >
              ▼
            </button>
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-sm text-neutral-500">ชื่อคอร์ด</p>
          <p className="truncate text-3xl font-semibold">{selected ?? '—'}</p>
          {capo > 0 && selected && (
            <p className="text-sm text-neutral-400">
              capo {capo} → เสียงจริง <span className="font-semibold text-neutral-100">{transposeChordName(selected, capo)}</span>
            </p>
          )}
          <p className="mt-1 font-mono text-sm text-neutral-500">{formatVoicing(voicing)}</p>

          {names.length > 1 && (
            <button onClick={() => setShowAll((v) => !v)} className="mt-2 text-sm text-neutral-300 underline underline-offset-4">
              {showAll ? 'ซ่อนชื่ออื่น' : `ดูทั้งหมด (${names.length})`}
            </button>
          )}
          {showAll && (
            <div className="mt-2 flex flex-wrap gap-2">
              {names.map((n) => (
                <button
                  key={n.name}
                  onClick={() => setChosenName(n.name)}
                  className={`${chip} ${n.name === selected ? 'bg-red-600' : 'bg-neutral-800 active:bg-neutral-700'}`}
                >
                  {n.name}
                </button>
              ))}
            </div>
          )}

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              onClick={() => playChord(voicing, { capo })}
              disabled={voicing.every((f) => f < 0)}
              className={`${chip} bg-neutral-100 font-medium text-neutral-900 disabled:opacity-30`}
            >
              ▶ ฟังเสียง
            </button>
            <button onClick={() => update(EMPTY)} className={`${chip} bg-neutral-800`}>
              ล้าง
            </button>
          </div>
        </div>
      </div>

      {/* โน้ตจริงบนคีย์เปียโน (เสียงจริงรวม capo) */}
      {voicing.some((fret) => fret >= 0) && <PianoKeys notes={voicingToMidi(voicing, capo)} className="w-full max-w-md" />}

      <form
        onSubmit={(event) => {
          event.preventDefault()
          const parsed = parseVoicing(typed)
          if (!parsed) return
          update(parsed)
          const pressed = parsed.filter((f) => f > 0)
          setStartFret(Math.max(0, ...pressed) <= WINDOW - 1 ? 1 : Math.min(...pressed))
          setTyped('')
        }}
        className="flex gap-2"
      >
        <input
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          placeholder="หรือพิมพ์ท่า เช่น X-5-7-5-6-5"
          autoCapitalize="characters"
          className="min-w-0 flex-1 rounded-lg bg-neutral-800 px-3 py-2 font-mono text-sm outline-none ring-1 ring-neutral-700 focus:ring-neutral-500"
        />
        <button className={`${chip} bg-neutral-800`}>ใส่</button>
      </form>

      {onSave && (
        <button
          onClick={() => onSave({ voicing, chosenName: selected })}
          disabled={!selected}
          className="rounded-lg bg-red-600 py-3 font-medium disabled:opacity-40"
        >
          {saveLabel}
        </button>
      )}
    </div>
  )
}
