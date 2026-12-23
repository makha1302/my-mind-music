import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { chordDisplayName } from '../lib/music/chords'
import { capoForTranspose, transposeChord, transposeKey } from '../lib/music/transpose'
import { getChords, transposeSong } from '../lib/projects'
import Icon from './Icon'
import KeyChip from './KeyChip'
import Sheet from './Sheet'

const step = 'flex size-12 items-center justify-center rounded-[10px] bg-neutral-800 active:bg-neutral-700'

// เปลี่ยนคีย์ทั้งเพลง: เลือกกี่ครึ่งเสียง ดูตัวอย่างก่อน แล้วเลือกวิธี (เปลี่ยนท่า / ใช้ capo)
export default function TransposeSheet({ project, onClose }) {
  const chords = useLiveQuery(() => getChords(project.id), [project.id])
  const [semitones, setSemitones] = useState(0)
  const [error, setError] = useState('')
  const capo = capoForTranspose(project.capo ?? 0, semitones)
  const newKey = transposeKey(project.key, semitones)

  async function apply(mode) {
    setError('')
    try {
      await transposeSong(project.id, semitones, mode)
      onClose()
    } catch (err) {
      setError(err.message)
    }
  }

  const direction = semitones === 0 ? 'ยังไม่เปลี่ยน' : `${semitones > 0 ? 'ขึ้น' : 'ลง'} ${Math.abs(semitones)} ครึ่งเสียง`

  return (
    <Sheet title="เปลี่ยนคีย์เพลง" onClose={onClose}>
      <div className="flex items-center justify-center gap-4">
        <button onClick={() => setSemitones((s) => Math.max(-11, s - 1))} className={step} aria-label="ลงครึ่งเสียง">
          <Icon name="minus" />
        </button>
        <div className="min-w-40 text-center">
          <p className="text-lg font-semibold">{direction}</p>
          {project.key && (
            <p className="text-sm text-neutral-400">
              <KeyChip value={project.key} /> → <KeyChip value={newKey} />
            </p>
          )}
        </div>
        <button onClick={() => setSemitones((s) => Math.min(11, s + 1))} className={step} aria-label="ขึ้นครึ่งเสียง">
          <Icon name="plus" />
        </button>
      </div>

      {chords?.length > 0 && semitones !== 0 && (
        <div className="mt-4 rounded-2xl bg-neutral-950 p-4 text-sm">
          <p className="label mb-1">ท่าคอร์ดใหม่ (ถ้าเลือก "เปลี่ยนท่าคอร์ด")</p>
          <p className="leading-relaxed">
            {chords
              .map((chord) => {
                const before = chordDisplayName(chord).shape
                const after = transposeChord(chord, semitones)
                return `${before} → ${after ? chordDisplayName(after).shape : '?'}`
              })
              .join(',  ')}
          </p>
        </div>
      )}

      <div className="mt-4 flex flex-col gap-2">
        <button
          onClick={() => apply('shapes')}
          disabled={semitones === 0}
          className="btn btn-primary min-h-12"
        >
          เปลี่ยนท่าคอร์ดทุกตัว
        </button>
        <button
          onClick={() => apply('capo')}
          disabled={semitones === 0 || capo == null}
          className="btn min-h-12"
        >
          {capo == null ? 'ใช้ capo แทนไม่ได้ (capo ต้องอยู่ช่อง 0–12)' : `ท่าเดิม ใช้ capo ${capo === 0 ? 'ไม่มี' : `ช่อง ${capo}`} แทน`}
        </button>
        {error && <p className="text-sm text-amber-400">{error}</p>}
      </div>
    </Sheet>
  )
}
