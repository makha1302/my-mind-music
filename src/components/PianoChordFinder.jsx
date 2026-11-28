import { useState } from 'react'
import { nameChord, transposeChordName } from '../lib/music/chordNames'
import { playChord, playPianoKeys } from '../lib/music/chordSound'
import { mod12, noteName } from '../lib/music/notes'
import { findVoicings } from '../lib/music/voicingSearch'
import ChordDiagram from './ChordDiagram'
import PianoKeys from './PianoKeys'

const FROM = 48 // C3
const OCTAVES = 2
const chip = 'rounded-full px-3 py-1.5 text-sm'

// เปียโน → กีตาร์ (SPEC ฟีเจอร์ทีหลัง): จิ้มโน้ตบนคีย์เปียโน (เสียงจริง) → แอปบอกชื่อคอร์ด
// แล้วหาท่ากีตาร์ที่จับได้จริงซึ่งมีโน้ตครบ + เบสตรงกับโน้ตต่ำสุดที่จิ้ม
// capo = ท่าที่หาให้เป็นท่าบนกีตาร์ที่หนีบ capo แล้ว (เสียงที่ออกมายังเป็นโน้ตที่จิ้มเป๊ะ)
// onPick ไม่ส่งมา = ใช้เป็นเครื่องมือหาชื่อ/ท่าเฉยๆ (หน้า #/chords)
export default function PianoChordFinder({ capo = 0, onPick }) {
  const [keys, setKeys] = useState([])
  const [chosenName, setChosenName] = useState(null)
  const [showAll, setShowAll] = useState(false)

  const pitchClasses = [...new Set(keys.map(mod12))]
  const bass = keys.length ? mod12(Math.min(...keys)) : null
  const names = pitchClasses.length >= 2 ? nameChord(pitchClasses, bass) : []
  const selected = names.find((n) => n.name === chosenName)?.name ?? names[0]?.name ?? null

  // ท่าที่เบสตรงก่อน ถ้าไม่มีเลยค่อยยอมให้เบสเป็นโน้ตอื่นในคอร์ด
  const shifted = pitchClasses.map((pc) => pc - capo)
  let voicings = []
  let bassMatches = true
  if (pitchClasses.length >= 2) {
    voicings = findVoicings(shifted, bass - capo, { limit: 6 })
    if (voicings.length === 0) {
      voicings = findVoicings(shifted, null, { limit: 6 })
      bassMatches = false
    }
  }
  // ชื่อที่เก็บกับคอร์ด = ชื่อตามท่าจับ (ถ้าหนีบ capo ชื่อท่าจะต่ำกว่าเสียงจริง)
  const shapeName = selected && bassMatches ? transposeChordName(selected, -capo) : null

  function toggle(midi) {
    setChosenName(null)
    if (keys.includes(midi)) {
      setKeys(keys.filter((key) => key !== midi))
    } else {
      setKeys([...keys, midi])
      playPianoKeys([midi])
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <PianoKeys
        notes={keys}
        from={FROM}
        octaves={OCTAVES}
        onTapKey={toggle}
        className="w-full touch-none select-none"
      />

      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => playPianoKeys(keys)}
          disabled={keys.length === 0}
          className={`${chip} bg-neutral-800 disabled:opacity-30`}
        >
          ▶ ฟังโน้ตที่จิ้ม
        </button>
        <button
          onClick={() => {
            setKeys([])
            setChosenName(null)
          }}
          disabled={keys.length === 0}
          className={`${chip} bg-neutral-800 disabled:opacity-30`}
        >
          ล้าง
        </button>
        {keys.length > 0 && (
          <span className="text-xs text-neutral-500">
            {[...keys]
              .sort((a, b) => a - b)
              .map(noteName)
              .join(' ')}
          </span>
        )}
      </div>

      {pitchClasses.length < 2 ? (
        <p className="text-sm text-neutral-500">จิ้มโน้ตบนคีย์เปียโนอย่างน้อย 2 ตัว (จิ้มซ้ำ = เอาออก) โน้ตซ้ายสุด = เบส</p>
      ) : (
        <>
          <div>
            <p className="mb-1 text-xs text-neutral-500">ชื่อคอร์ด{capo > 0 ? ' (เสียงจริง)' : ''}</p>
            {names.length === 0 ? (
              <p className="text-sm text-neutral-400">ชุดโน้ตนี้ยังไม่มีชื่อคอร์ดที่แอปรู้จัก</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {(showAll ? names : names.slice(0, 3)).map((n) => (
                  <button
                    key={n.name}
                    onClick={() => setChosenName(n.name)}
                    className={`${chip} ${n.name === selected ? 'bg-neutral-100 text-neutral-900' : 'bg-neutral-800'}`}
                  >
                    {n.name}
                  </button>
                ))}
                {names.length > 3 && (
                  <button onClick={() => setShowAll(!showAll)} className={`${chip} text-neutral-400`}>
                    {showAll ? 'ย่อ' : `ดูทั้งหมด (${names.length})`}
                  </button>
                )}
              </div>
            )}
          </div>

          <div>
            <p className="mb-1 text-xs text-neutral-500">
              ท่ากีตาร์{capo > 0 ? ` (หนีบ capo ช่อง ${capo}${shapeName ? ` จับท่า ${shapeName}` : ''})` : ''}
              {!bassMatches && voicings.length > 0 && ' — หาท่าที่เบสตรงไม่ได้ เลยเอาท่าที่โน้ตครบมาให้'}
            </p>
            {voicings.length === 0 ? (
              <p className="text-sm text-neutral-400">หาท่าที่จับได้ไม่เจอ (โน้ตเยอะไปสำหรับ 6 สาย?) ลองเอาโน้ตออกสักตัว</p>
            ) : (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {voicings.map((voicing) => (
                  <div key={voicing.join()} className="flex flex-col items-center rounded-xl bg-neutral-950 p-2">
                    <ChordDiagram voicing={voicing} className="w-20" />
                    <div className="mt-1 flex gap-1">
                      <button
                        onClick={() => playChord(voicing, { capo })}
                        className="rounded-full bg-neutral-800 px-3 py-0.5 text-xs"
                        aria-label="ฟังท่านี้"
                      >
                        ▶
                      </button>
                      {onPick && (
                        <button
                          onClick={() => onPick({ voicing, chosenName: shapeName })}
                          className="rounded-full bg-red-600 px-3 py-0.5 text-xs font-medium"
                        >
                          ใช้
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
