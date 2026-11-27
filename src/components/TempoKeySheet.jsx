import { useEffect, useRef, useState } from 'react'
import { analyzeClip, getClipAudio, useAnalyzingIds } from '../lib/analysis'
import { setClipTempoKey } from '../lib/ideas'
import { voicingsForChordName } from '../lib/music/chordShapes'
import { playChord, playNote } from '../lib/music/chordSound'
import { suggestChords } from '../lib/music/harmonize'
import { formatKey, NOTE_NAMES, noteName, parseKey } from '../lib/music/notes'
import { formatTab, melodyToTab } from '../lib/music/tab'
import { announcePlay, whenOtherPlays } from '../lib/playback'
import { createTapTempo } from '../lib/tapTempo'
import Sheet from './Sheet'

const chip = 'rounded-full bg-neutral-800 px-4 py-2 text-sm font-medium active:bg-neutral-700 disabled:opacity-40'

// แผ่นดู/แก้ BPM + Key ของคลิปเดียว (SPEC 3.5)
// - ½ / ×2 แก้กรณีตัววิเคราะห์ได้ครึ่ง/สองเท่า (ผิดแบบที่เจอบ่อยสุด)
// - tap tempo: เล่นคลิปแล้วแตะตามจังหวะ
// - พิมพ์ BPM เอง / เลือก Key เอง
// - วิเคราะห์ใหม่
export default function TempoKeySheet({ clip, onClose }) {
  const analyzing = useAnalyzingIds().has(clip.id)
  const [error, setError] = useState('')
  // ตัวเลือกอื่นจากการวิเคราะห์ครั้งล่าสุด (ไม่ได้เก็บลงฐานข้อมูล โชว์เฉพาะตอนเพิ่งวิเคราะห์)
  const [lastResult, setLastResult] = useState(null)

  async function reanalyze() {
    setError('')
    try {
      setLastResult(await analyzeClip(clip))
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <Sheet title={clip.name} onClose={onClose}>
      {(clip.bpmUnsure || clip.keyUnsure) && (
        <p className="mb-3 rounded-lg bg-amber-950 p-3 text-sm text-amber-200">
          {clip.bpmUnsure && 'คลิปสั้น BPM อาจคลาด ลองเล่นแล้ว "แตะตามจังหวะ" ยืนยัน'}
          {clip.bpmUnsure && clip.keyUnsure && ' · '}
          {clip.keyUnsure && 'Key ไม่ค่อยชัด (ใกล้เคียงหลายคีย์) ลองฟังเทียบกับตัวเลือกใกล้เคียง'}
        </p>
      )}
      {lastResult && lastResult.bpm == null && (
        <p className="mb-3 rounded-lg bg-neutral-950 p-3 text-sm text-neutral-300">
          คลิปสั้นเกินไปสำหรับหา BPM (ต้องยาวอย่างน้อย 4 วินาที) ใช้ "แตะตามจังหวะ" แทนได้
        </p>
      )}
      <TempoSection clip={clip} candidates={lastResult?.bpmCandidates} />
      <KeySection clip={clip} candidates={lastResult?.keyCandidates} />
      <MelodySection clip={clip} />

      <button
        onClick={reanalyze}
        disabled={analyzing}
        className="mt-6 rounded-lg bg-neutral-800 py-3 font-medium active:bg-neutral-700 disabled:opacity-50"
      >
        {analyzing ? 'กำลังวิเคราะห์...' : clip.bpm == null && clip.key == null ? 'วิเคราะห์ BPM + Key' : 'วิเคราะห์ใหม่'}
      </button>
      {error && <p className="mt-2 text-center text-sm text-amber-400">{error}</p>}
    </Sheet>
  )
}

function TempoSection({ clip, candidates }) {
  const [draft, setDraft] = useState('')
  const [tap, setTap] = useState({ bpm: null, count: 0 })
  // ตัวนับแตะสร้างครั้งเดียวต่อแผ่น (useState แบบฟังก์ชัน = เรียกแค่ครั้งแรก)
  const [tapper] = useState(createTapTempo)

  const setBpm = (bpm) => setClipTempoKey(clip.id, { bpm })
  const bpm = clip.bpm

  function onTap() {
    setTap(tapper.tap())
  }

  return (
    <section>
      <p className="text-sm text-neutral-500">BPM</p>
      <div className="flex items-center gap-2">
        <p className="min-w-24 text-4xl font-semibold tabular-nums">{bpm ?? '—'}</p>
        <button disabled={!bpm} onClick={() => setBpm(bpm / 2)} className={chip} aria-label="ครึ่งหนึ่ง">
          ½
        </button>
        <button disabled={!bpm} onClick={() => setBpm(bpm * 2)} className={chip} aria-label="สองเท่า">
          ×2
        </button>
      </div>

      {candidates?.length > 1 && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="text-sm text-neutral-500">ค่าอื่นที่เป็นไปได้</span>
          {candidates
            .filter((value) => value !== bpm)
            .map((value) => (
              <button key={value} onClick={() => setBpm(value)} className={chip}>
                {value}
              </button>
            ))}
        </div>
      )}

      <form
        onSubmit={(event) => {
          event.preventDefault()
          const value = Number(draft)
          if (value >= 20 && value <= 400) setBpm(value)
          setDraft('')
        }}
        className="mt-3 flex gap-2"
      >
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          inputMode="decimal"
          placeholder="พิมพ์ BPM เอง"
          className="min-w-0 flex-1 rounded-lg bg-neutral-800 px-3 py-2 outline-none ring-1 ring-neutral-700 focus:ring-neutral-500"
        />
        <button className={chip}>ตั้งค่า</button>
      </form>

      <div className="mt-3 rounded-xl bg-neutral-950 p-3">
        <div className="flex items-center gap-2">
          <PlayClipButton clip={clip} />
          <p className="flex-1 text-sm text-neutral-400">เล่นคลิปแล้วแตะปุ่มข้างล่างตามจังหวะ 4 ครั้งขึ้นไป</p>
        </div>
        <button
          onPointerDown={onTap}
          className="mt-2 w-full rounded-lg bg-red-600 py-5 text-lg font-semibold select-none active:bg-red-700"
        >
          แตะตามจังหวะ {tap.bpm ? `· ${tap.bpm} BPM` : tap.count ? `(${tap.count})` : ''}
        </button>
        {tap.bpm && (
          <button onClick={() => setBpm(tap.bpm)} className={`${chip} mt-2 w-full`}>
            ใช้ {tap.bpm} BPM
          </button>
        )}
      </div>
    </section>
  )
}

function KeySection({ clip, candidates }) {
  const current = parseKey(clip.key)
  const [mode, setMode] = useState(current?.mode ?? 'minor')
  const setKey = (key) => setClipTempoKey(clip.id, { key })

  return (
    <section className="mt-6">
      <div className="flex items-baseline justify-between">
        <p className="text-sm text-neutral-500">Key</p>
        <p className="text-2xl font-semibold">{clip.key ?? '—'}</p>
      </div>

      {candidates?.length > 1 && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="text-sm text-neutral-500">ใกล้เคียง</span>
          {candidates.slice(0, 4).filter((key) => key !== clip.key).map((key) => (
            <button key={key} onClick={() => setKey(key)} className={chip}>
              {key}
            </button>
          ))}
        </div>
      )}

      <div className="mt-3 flex gap-2">
        {['major', 'minor'].map((option) => (
          <button
            key={option}
            onClick={() => setMode(option)}
            className={`flex-1 rounded-lg py-2 text-sm ${mode === option ? 'bg-neutral-100 text-neutral-900' : 'bg-neutral-800'}`}
          >
            {option}
          </button>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-6 gap-2">
        {NOTE_NAMES.map((name, tonic) => {
          const selected = current && current.tonic === tonic && current.mode === mode
          return (
            <button
              key={name}
              onClick={() => setKey(formatKey({ tonic, mode }))}
              className={`rounded-lg py-2 text-sm font-medium ${selected ? 'bg-red-600' : 'bg-neutral-800 active:bg-neutral-700'}`}
            >
              {name}
            </button>
          )
        })}
      </div>
    </section>
  )
}

// ปุ่มเล่น/หยุดคลิปเล็กๆ ใช้ฟังตอนแตะ tap tempo
function PlayClipButton({ clip }) {
  const audioRef = useRef(null)
  const [playing, setPlaying] = useState(false)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const audio = audioRef.current
    const stopListening = whenOtherPlays(audio, () => setPlaying(false))
    return () => {
      stopListening()
      audio.pause()
      if (audio.src) URL.revokeObjectURL(audio.src)
    }
  }, [])

  async function toggle() {
    const audio = audioRef.current
    if (playing) {
      audio.pause()
      setPlaying(false)
      return
    }
    if (!audio.src) {
      setLoading(true)
      try {
        audio.src = URL.createObjectURL(await getClipAudio(clip))
      } catch {
        setLoading(false)
        return
      }
      setLoading(false)
    }
    audio.loop = true
    announcePlay(audio)
    try {
      await audio.play()
      setPlaying(true)
    } catch {
      setPlaying(false)
    }
  }

  return (
    <>
      <audio ref={audioRef} hidden onPause={() => setPlaying(false)} />
      <button
        onClick={toggle}
        disabled={loading}
        aria-label={playing ? 'หยุด' : 'เล่นวน'}
        className="flex size-11 shrink-0 items-center justify-center rounded-full bg-neutral-800 disabled:opacity-40"
      >
        <svg viewBox="0 0 24 24" className="size-5 fill-current" aria-hidden="true">
          {playing ? <rect x="6" y="6" width="12" height="12" rx="1.5" /> : <path d="M8 5.5v13l10.5-6.5z" />}
        </svg>
      </button>
    </>
  )
}

// ทำนองที่แกะได้จากเสียงฮัม: ชื่อโน้ตเรียงตามที่ร้อง + กดฟังเป็นเสียงกีตาร์ (ช่วยหาโน้ตบนกีตาร์)
// ตัวเลขหลังชื่อโน้ต = อ็อกเทฟ (C4 = โด กลางเปียโน, สาย E ต่ำสุดของกีตาร์ = E2)
const withOctave = (midi) => `${noteName(midi)}${Math.floor(midi / 12) - 1}`

function MelodySection({ clip }) {
  const [playing, setPlaying] = useState(false)
  const [showTab, setShowTab] = useState(false)
  const timers = useRef([])
  const melody = clip.melody

  // ออกจากแผ่น = หยุดเล่น
  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  function play() {
    timers.current.forEach(clearTimeout)
    if (playing) {
      setPlaying(false)
      return
    }
    setPlaying(true)
    const start = melody[0].start
    timers.current = melody.map((note) => setTimeout(() => playNote(note.midi), (note.start - start) * 1000))
    const last = melody[melody.length - 1]
    timers.current.push(setTimeout(() => setPlaying(false), (last.start - start + last.duration) * 1000 + 300))
  }

  return (
    <section className="mt-6">
      <div className="flex items-center justify-between">
        <p className="text-sm text-neutral-500">ทำนอง (แกะจากเสียงโดยประมาณ)</p>
        {melody?.length > 0 && (
          <button onClick={play} className={chip}>
            {playing ? '■ หยุด' : '▶ ฟังเป็นกีตาร์'}
          </button>
        )}
      </div>
      {melody?.length > 0 ? (
        <>
          <p className="mt-2 flex flex-wrap gap-1 font-mono text-sm">
            {melody.map((note, i) => (
              <span key={i} className="rounded bg-neutral-800 px-1.5 py-0.5">
                {withOctave(note.midi)}
              </span>
            ))}
          </p>
          <button onClick={() => setShowTab((v) => !v)} className="mt-2 text-sm text-neutral-300 underline underline-offset-4">
            {showTab ? 'ซ่อนแท็บกีตาร์' : 'ดูเป็นแท็บกีตาร์ (สายไหน ช่องไหน)'}
          </button>
          <SuggestedChords clip={clip} />
          {showTab && (
            // แท็บ: 6 บรรทัด = 6 สาย (e บนสุด = สายเล็กสุด) ตัวเลข = ช่องที่กด อ่านจากซ้ายไปขวา
            <pre className="mt-2 overflow-x-auto rounded-lg bg-neutral-950 p-3 text-xs leading-snug text-neutral-200">
              {formatTab(melodyToTab(melody.map((note) => note.midi)))}
            </pre>
          )}
        </>
      ) : (
        <p className="mt-1 text-sm text-neutral-500">
          {melody ? 'ไม่เจอโน้ตที่ร้องชัดๆ' : 'กด "วิเคราะห์" แล้วจะแกะโน้ตทำนองให้ด้วย'}
        </p>
      )}
    </section>
  )
}

// คอร์ดที่น่าจะเข้ากับทำนอง (ห้องละคอร์ด ตาม BPM/Key ของคลิป) + ฟังเป็นเสียงกีตาร์
// เป็นแค่จุดตั้งต้นให้ไปลองบนกีตาร์ (ใช้คอร์ดในคีย์ล้วนๆ) ในหน้าเพลงกด "ใช้คอร์ดแนะนำ" ใส่ลงทางเดินคอร์ดได้
function SuggestedChords({ clip }) {
  const timers = useRef([])
  const [playing, setPlaying] = useState(false)
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const chords = suggestChords(clip.melody, clip.key, clip.bpm)
  if (chords.length === 0) return null

  function play() {
    timers.current.forEach(clearTimeout)
    if (playing) {
      setPlaying(false)
      return
    }
    setPlaying(true)
    const first = chords[0].start
    timers.current = chords.map((chord) =>
      setTimeout(() => {
        const voicing = voicingsForChordName(chord.name)[0]?.voicing
        if (voicing) playChord(voicing)
      }, (chord.start - first) * 1000),
    )
    timers.current.push(setTimeout(() => setPlaying(false), (chords.at(-1).end - first) * 1000))
  }

  return (
    <div className="mt-3 rounded-lg bg-neutral-950 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-neutral-500">คอร์ดที่น่าจะเข้ากัน (ห้องละคอร์ด)</p>
        <button onClick={play} className={chip}>
          {playing ? '■ หยุด' : '▶ ฟัง'}
        </button>
      </div>
      <p className="mt-1 font-semibold">{chords.map((chord) => chord.name).join(' | ')}</p>
      <p className="mt-1 text-xs text-neutral-500">เป็นจุดตั้งต้นให้ลองบนกีตาร์ ใช้คอร์ดในคีย์ {clip.key} ล้วนๆ · หน้าเพลง → ไอเดีย → "ใช้คอร์ดแนะนำ"</p>
    </div>
  )
}
