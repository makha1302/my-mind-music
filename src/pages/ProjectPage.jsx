import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useEffect, useRef, useState } from 'react'
import CapoPicker from '../components/CapoPicker'
import ChordProgression from '../components/ChordProgression'
import EditableName from '../components/EditableName'
import HandwritingPages from '../components/HandwritingPages'
import KeyPickerSheet from '../components/KeyPickerSheet'
import LinkedIdeas from '../components/LinkedIdeas'
import PageHeader from '../components/PageHeader'
import Sheet from '../components/Sheet'
import TransposeSheet from '../components/TransposeSheet'
import VocalList from '../components/VocalList'
import { safeName, shareOrDownload } from '../lib/audioFile'
import { copyText } from '../lib/clipboard'
import { db } from '../lib/db'
import { flushHandwriting, pageImage } from '../lib/handwriting'
import { deleteProject, getLinkedClips, songAsText, updateProject } from '../lib/projects'
import { goBack } from '../lib/useHashRoute'
import { useMediaQuery } from '../lib/useMediaQuery'

// หน้าเพลง 1 เพลง (SPEC 4): Key + Capo ด้านบน แล้วแบ่งเป็นแท็บ
// เนื้อเพลง (ลายมือ) / โน้ต (พิมพ์) / คอร์ด / เสียงร้อง / ไอเดีย (คลิปที่ผูก)
// จอกว้าง (ไอแพดแนวนอน, คอม) = เนื้อเพลงอยู่ซ้ายตลอด แท็บอื่นอยู่ขวา เขียนเนื้อไปดูคอร์ดไปได้
const TABS = [
  ['lyrics', '✍️ เนื้อเพลง'],
  ['notes', '📝 โน้ต'],
  ['chords', '🎸 คอร์ด'],
  ['vocals', '🎤 เสียงร้อง'],
  ['ideas', '💡 ไอเดีย'],
]

export default function ProjectPage({ id }) {
  const project = useLiveQuery(async () => (await db.projects.get(id)) ?? null, [id])
  const wide = useMediaQuery('(min-width: 1024px)')
  const [tab, setTab] = useState('lyrics')
  const [keyOpen, setKeyOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [transposeOpen, setTransposeOpen] = useState(false)
  const [copied, setCopied] = useState(null) // null | 'ok' | 'fail'
  // การเซฟลายมือครั้งล่าสุด: ก่อนทำรูป/คัดลอก สั่งเซฟเส้นที่ค้าง แล้วรอให้ลงเครื่องก่อนค่อยอ่าน
  const lastSave = useRef(Promise.resolve())
  const saveHandwriting = useCallback(
    (doc) => {
      lastSave.current = updateProject(id, { handwriting: doc })
      return lastSave.current
    },
    [id],
  )
  const latestSong = useCallback(async () => {
    flushHandwriting()
    await lastSave.current
    return db.projects.get(id)
  }, [id])

  if (project === undefined) return null
  if (project === null || project.deleted) {
    return (
      <>
        <PageHeader title="ไม่เจอเพลงนี้" onBack={() => goBack('#/projects')} />
        <p className="mt-8 text-center text-neutral-500">เพลงนี้ถูกลบไปแล้ว หรือยังซิงก์มาไม่ถึงเครื่องนี้</p>
      </>
    )
  }

  // จอกว้าง: แท็บเนื้อเพลงย้ายไปอยู่คอลัมน์ซ้ายถาวร
  const sideTabs = wide ? TABS.filter(([value]) => value !== 'lyrics') : TABS
  const currentTab = wide && tab === 'lyrics' ? 'chords' : tab

  return (
    <>
      <PageHeader
        title={<EditableName value={project.title} onSave={(title) => updateProject(id, { title })} />}
        onBack={() => goBack('#/projects')}
        right={
          <button onClick={() => setMenuOpen(true)} className="rounded-full px-3 py-2 active:bg-neutral-800" aria-label="ตัวเลือกเพลง">
            ⋯
          </button>
        }
      />

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 pb-2">
        <button onClick={() => setKeyOpen(true)} className="flex items-center gap-2 rounded-full bg-neutral-900 px-3 py-1.5">
          <span className="text-sm text-neutral-500">Key</span>
          <span className="font-semibold">{project.key ?? 'ยังไม่ตั้ง'}</span>
        </button>
        <CapoPicker value={project.capo ?? 0} onChange={(capo) => updateProject(id, { capo })} />
      </div>

      <div className={`flex min-h-0 flex-1 ${wide ? 'gap-4 px-4' : 'flex-col'}`}>
        {wide && (
          <main className="min-h-0 flex-[3] overflow-y-auto pb-8">
            <HandwritingPages key={id} value={project.handwriting} onChange={saveHandwriting} />
          </main>
        )}

        <div className={`flex min-h-0 flex-col ${wide ? 'flex-[2]' : 'flex-1'}`}>
          <nav className={`flex gap-1 overflow-x-auto pb-2 ${wide ? '' : 'px-4'}`}>
            {sideTabs.map(([value, label]) => (
              <button
                key={value}
                onClick={() => setTab(value)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-sm ${currentTab === value ? 'bg-neutral-100 text-neutral-900' : 'bg-neutral-900 active:bg-neutral-800'}`}
              >
                {label}
              </button>
            ))}
          </nav>
          <main className={`min-h-0 flex-1 overflow-y-auto pb-8 ${wide ? '' : 'px-4'}`}>
            {currentTab === 'lyrics' && <HandwritingPages key={id} value={project.handwriting} onChange={saveHandwriting} />}
            {currentTab === 'notes' && <NotesEditor key={id} project={project} />}
            {currentTab === 'chords' && <ChordProgression project={project} />}
            {currentTab === 'vocals' && <VocalList projectId={id} />}
            {currentTab === 'ideas' && <LinkedIdeas projectId={id} />}
          </main>
        </div>
      </div>

      {keyOpen && (
        <ProjectKeySheet
          project={project}
          onClose={() => setKeyOpen(false)}
          onPick={(key) => {
            updateProject(id, { key })
            setKeyOpen(false)
          }}
        />
      )}

      {menuOpen && (
        <Sheet title={project.title} onClose={() => setMenuOpen(false)}>
          <div className="flex flex-col gap-2">
            <button
              onClick={() => {
                setMenuOpen(false)
                setTransposeOpen(true)
              }}
              className="rounded-lg bg-neutral-800 py-3"
            >
              🎚️ เปลี่ยนคีย์เพลง (ร้องแล้วสูง/ต่ำไป)
            </button>
            <button
              onClick={async () => {
                try {
                  await copyText(latestSong().then(() => songAsText(id)))
                  setCopied('ok')
                } catch {
                  // บางเบราว์เซอร์ไม่ให้คัดลอก → บอกให้รู้
                  setCopied('fail')
                }
                setTimeout(() => setCopied(null), 1500)
              }}
              className="rounded-lg bg-neutral-800 py-3"
            >
              {copied === 'ok' ? 'คัดลอกแล้ว ✓' : copied === 'fail' ? 'คัดลอกไม่ได้ ✗ (เบราว์เซอร์ไม่ให้)' : '📋 คัดลอกเพลงเป็นข้อความ (Key, คอร์ด, โน้ต)'}
            </button>
            <div className="grid grid-cols-2 gap-2">
              {[
                [false, '🖼️ หน้าเนื้อเพลงเป็นรูป'],
                [true, '🖨️ รูปพื้นขาว (ไว้พิมพ์)'],
              ].map(([light, label]) => (
                <button
                  key={label}
                  onClick={async () => {
                    const song = await latestSong()
                    const blob = await pageImage(song?.handwriting ?? project.handwriting, { light })
                    await shareOrDownload(new File([blob], `${safeName(project.title)}${light ? ' (พื้นขาว)' : ''}.png`, { type: 'image/png' }))
                  }}
                  className="rounded-lg bg-neutral-800 px-2 py-3 text-sm"
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              onClick={() => {
                if (!window.confirm(`ลบเพลง "${project.title}"? (กู้คืนได้จากถังขยะในหน้ารายการเพลง)`)) return
                deleteProject(id)
                goBack('#/projects')
              }}
              className="rounded-lg bg-neutral-800 py-3 text-red-400"
            >
              ลบเพลงนี้
            </button>
          </div>
        </Sheet>
      )}

      {transposeOpen && <TransposeSheet project={project} onClose={() => setTransposeOpen(false)} />}
    </>
  )
}

// คีย์จากคลิปที่ผูกไว้ = ทางลัดตอนตั้งคีย์เพลง (หา BPM/Key ในห้องไอเดียไว้แล้ว ไม่ต้องจำ)
function ProjectKeySheet({ project, onPick, onClose }) {
  const linked = useLiveQuery(() => getLinkedClips(project.id), [project.id])
  const suggestions = [...new Set((linked ?? []).map((clip) => clip.key).filter(Boolean))]
  return <KeyPickerSheet value={project.key} suggestions={suggestions} onPick={onPick} onClose={onClose} />
}

// ช่องพิมพ์โน้ตสั้นๆ (SPEC 4.1: ไว้ใช้ตอนมือถือ/คอม) เซฟเองหลังหยุดพิมพ์ครู่หนึ่ง
function NotesEditor({ project }) {
  const [text, setText] = useState(project.notesText ?? '')
  const timer = useRef(null)
  const pending = useRef(null)

  const flush = useCallback(() => {
    clearTimeout(timer.current)
    if (pending.current == null) return
    updateProject(project.id, { notesText: pending.current })
    pending.current = null
  }, [project.id])

  useEffect(() => flush, [flush])

  return (
    <textarea
      value={text}
      onChange={(event) => {
        setText(event.target.value)
        pending.current = event.target.value
        clearTimeout(timer.current)
        timer.current = setTimeout(flush, 700)
      }}
      onBlur={flush}
      placeholder="จดเนื้อ/ไอเดียสั้นๆ ตรงนี้ (เช่นตอนใช้มือถือ)"
      className="h-[60dvh] w-full resize-none rounded-xl bg-neutral-900 p-3 leading-relaxed outline-none ring-1 ring-neutral-800 focus:ring-neutral-600"
    />
  )
}
