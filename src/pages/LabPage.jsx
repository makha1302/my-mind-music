import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import PageHeader from '../components/PageHeader'
import { analyzeBlobVariants, getClipAudio } from '../lib/analysis'
import { GRADE_LABEL, gradeKey, gradeTempo } from '../lib/analysis/grading.js'
import { db } from '../lib/db'
import { formatDuration } from '../lib/format'
import { formatKey, parseKey } from '../lib/music/notes'
import { goBack } from '../lib/useHashRoute'

// ห้องทดลอง BPM + Key (ขั้น 2.1): เทียบผลของตัววิเคราะห์กับค่าจาก vocalremover.org
// - กรอกค่าจริงของแต่ละคลิป (จำไว้ในเครื่องนี้)
// - กด "วิเคราะห์" → ได้ผลจากหลายการตั้งค่าเรียงกัน + ✓ / ½×2 / ใกล้ / ✗
// - สรุปท้ายหน้าว่าการตั้งค่าไหนตรงกี่คลิป
// เปิดจากหน้าบัญชี → "ห้องทดลอง BPM/Key" (แอปบนหน้าจอโฮมไม่มีช่องพิมพ์ URL)

// การตั้งค่าที่เอามาเทียบกัน (อันแรก = ที่แอปใช้จริง)
const VARIANTS = {
  'ค่าที่แอปใช้': {},
  'Key แบบ KK': { keyProfile: 'kk' },
  'Key แบบ Temperley': { keyProfile: 'temperley' },
  'Key นับตามความยาว': { keyWeighting: 'duration' },
  'BPM ไม่เช็กโน้ตประจุด': { tempo: { dottedCheck: 0 } },
  'BPM ถ่วงช้าลง (100)': { tempo: { priorCenter: 100 } },
}

const TRUTH_KEY = 'labTruth'

function loadTruth() {
  try {
    return JSON.parse(localStorage.getItem(TRUTH_KEY)) ?? {}
  } catch {
    return {}
  }
}

function saveTruth(truth) {
  try {
    localStorage.setItem(TRUTH_KEY, JSON.stringify(truth))
  } catch {
    // จำไม่ได้ก็แค่ต้องกรอกใหม่
  }
}

export default function LabPage() {
  const clips = useLiveQuery(() => db.clips.where('status').equals('done').reverse().sortBy('createdAt'))
  const [truth, setTruth] = useState(loadTruth)
  // { [clipId]: { results, elapsedMs } หรือ { error } }
  const [results, setResults] = useState({})
  const [running, setRunning] = useState(null)

  function updateTruth(clipId, field, value) {
    const next = { ...truth, [clipId]: { ...truth[clipId], [field]: value } }
    setTruth(next)
    saveTruth(next)
  }

  async function analyze(clip) {
    setRunning(clip.id)
    try {
      const result = await analyzeBlobVariants(await getClipAudio(clip), VARIANTS)
      setResults((previous) => ({ ...previous, [clip.id]: result }))
    } catch (error) {
      setResults((previous) => ({ ...previous, [clip.id]: { error: error.message } }))
    } finally {
      setRunning(null)
    }
  }

  async function analyzeAllWithTruth() {
    for (const clip of clips) {
      if (truth[clip.id]?.bpm || truth[clip.id]?.key) await analyze(clip)
    }
  }

  const withTruth = clips?.filter((clip) => truth[clip.id]?.bpm || truth[clip.id]?.key) ?? []

  return (
    <>
      <PageHeader title="🧪 ห้องทดลอง BPM/Key" onBack={() => goBack('#/account')} />
      <main className="flex-1 overflow-y-auto px-4 pb-8">
        <p className="text-sm text-neutral-400">
          1. เอาคลิปไปเข้า vocalremover.org แล้วกรอก BPM + Key ที่ได้ลงช่องของแต่ละคลิป
          <br />
          2. กด "วิเคราะห์คลิปที่กรอกแล้ว" แล้วดูสรุปท้ายหน้า
        </p>
        <button
          onClick={analyzeAllWithTruth}
          disabled={running != null || withTruth.length === 0}
          className="mt-3 w-full rounded-lg bg-red-600 py-3 font-medium disabled:opacity-40"
        >
          {running ? 'กำลังวิเคราะห์...' : `วิเคราะห์คลิปที่กรอกแล้ว (${withTruth.length})`}
        </button>

        <Summary clips={withTruth} truth={truth} results={results} />

        <ul className="mt-4 divide-y divide-neutral-800">
          {clips?.map((clip) => (
            <LabClip
              key={clip.id}
              clip={clip}
              truth={truth[clip.id] ?? {}}
              result={results[clip.id]}
              running={running === clip.id}
              disabled={running != null}
              onTruth={(field, value) => updateTruth(clip.id, field, value)}
              onAnalyze={() => analyze(clip)}
            />
          ))}
        </ul>
      </main>
    </>
  )
}

function LabClip({ clip, truth, result, running, disabled, onTruth, onAnalyze }) {
  const input = 'w-full rounded bg-neutral-800 px-2 py-1 text-sm outline-none ring-1 ring-neutral-700 focus:ring-neutral-500'
  return (
    <li className="py-3">
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 truncate">{clip.name}</p>
        <span className="text-sm text-neutral-500">{formatDuration(clip.duration)}</span>
        <button
          onClick={onAnalyze}
          disabled={disabled}
          className="rounded-full bg-neutral-800 px-3 py-1 text-sm active:bg-neutral-700 disabled:opacity-40"
        >
          {running ? '...' : 'วิเคราะห์'}
        </button>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <label className="text-xs text-neutral-500">
          BPM จาก vocalremover
          <input
            value={truth.bpm ?? ''}
            onChange={(event) => onTruth('bpm', event.target.value)}
            inputMode="decimal"
            placeholder="เช่น 128"
            className={input}
          />
        </label>
        <label className="text-xs text-neutral-500">
          Key จาก vocalremover
          <input
            value={truth.key ?? ''}
            onChange={(event) => onTruth('key', event.target.value)}
            onBlur={(event) => {
              // แปลง "am" / "A min" ให้เป็นรูปแบบเดียวกัน "A minor"
              const parsed = parseKey(event.target.value)
              if (parsed) onTruth('key', formatKey(parsed))
            }}
            placeholder="เช่น A minor"
            className={input}
          />
        </label>
      </div>

      {result?.error && <p className="mt-2 text-sm text-amber-400">{result.error}</p>}
      {result?.results && (
        <table className="mt-2 w-full text-left text-sm">
          <tbody>
            {Object.entries(result.results).map(([name, r]) => {
              const tempoGrade = gradeTempo(r.bpm, Number(truth.bpm))
              const keyGrade = gradeKey(r.key, truth.key)
              return (
                <tr key={name} className="border-t border-neutral-900">
                  <td className="py-1 pr-2 text-neutral-400">{name}</td>
                  <td className="py-1 pr-2 tabular-nums">
                    {r.bpm ?? '—'} {tempoGrade && <Grade grade={tempoGrade} />}
                  </td>
                  <td className="py-1">
                    {r.key ?? '—'} {keyGrade && <Grade grade={keyGrade} />}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      {result?.results && (
        <p className="mt-1 text-xs text-neutral-500">
          ใช้เวลา {(result.elapsedMs / 1000).toFixed(1)} วินาที · BPM อื่นที่เป็นไปได้{' '}
          {result.results['ค่าที่แอปใช้'].bpmCandidates.join(', ')} · ร้องเพี้ยนเฉลี่ย {result.results['ค่าที่แอปใช้'].tuningCents} cent
        </p>
      )}
    </li>
  )
}

function Grade({ grade }) {
  const color = grade === 'exact' ? 'text-green-400' : grade === 'wrong' ? 'text-red-400' : 'text-amber-400'
  return <span className={`font-semibold ${color}`}>{GRADE_LABEL[grade]}</span>
}

// สรุปว่าการตั้งค่าไหนตรงกี่คลิป (นับเฉพาะคลิปที่กรอกค่าจริงและวิเคราะห์แล้ว)
function Summary({ clips, truth, results }) {
  const analyzed = clips.filter((clip) => results[clip.id]?.results)
  if (analyzed.length === 0) return null
  return (
    <div className="mt-4 rounded-xl bg-neutral-900 p-3">
      <p className="mb-2 text-sm font-semibold">สรุป {analyzed.length} คลิป</p>
      <table className="w-full text-left text-sm">
        <thead className="text-neutral-500">
          <tr>
            <th className="pr-2 font-normal">การตั้งค่า</th>
            <th className="pr-2 font-normal">BPM ✓ / ½×2 / ✗</th>
            <th className="font-normal">Key ✓ / ใกล้ / ✗</th>
          </tr>
        </thead>
        <tbody>
          {Object.keys(VARIANTS).map((name) => {
            const tempo = { exact: 0, octave: 0, wrong: 0 }
            const key = { exact: 0, relative: 0, wrong: 0 }
            for (const clip of analyzed) {
              const r = results[clip.id].results[name]
              const t = gradeTempo(r.bpm, Number(truth[clip.id].bpm))
              const k = gradeKey(r.key, truth[clip.id].key)
              if (t) tempo[t]++
              if (k) key[k]++
            }
            return (
              <tr key={name} className="border-t border-neutral-800">
                <td className="py-1 pr-2 text-neutral-400">{name}</td>
                <td className="py-1 pr-2 tabular-nums">
                  {tempo.exact} / {tempo.octave} / {tempo.wrong}
                </td>
                <td className="py-1 tabular-nums">
                  {key.exact} / {key.relative} / {key.wrong}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-neutral-500">แคปหน้านี้ส่งให้ Claude ได้เลย จะได้จูนต่อจากผลจริง</p>
    </div>
  )
}
