import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useEffect, useRef, useState } from 'react'
import CapoPicker from '../components/CapoPicker'
import ChordProgression from '../components/ChordProgression'
import EditableName from '../components/EditableName'
import EmptyState from '../components/EmptyState'
import HandwritingPages from '../components/HandwritingPages'
import Icon from '../components/Icon'
import KeyChip from '../components/KeyChip'
import KeyPickerSheet from '../components/KeyPickerSheet'
import LinkedIdeas from '../components/LinkedIdeas'
import PageHeader from '../components/PageHeader'
import Segmented from '../components/Segmented'
import Sheet from '../components/Sheet'
import TransposeSheet from '../components/TransposeSheet'
import VocalList from '../components/VocalList'
import { safeName, shareOrDownload } from '../lib/audioFile'
import { copyText } from '../lib/clipboard'
import { askConfirm } from '../lib/confirm'
import { db } from '../lib/db'
import { flushHandwriting, pageImage } from '../lib/handwriting'
import { deleteProject, getLinkedClips, songAsText, updateProject } from '../lib/projects'
import { goBack } from '../lib/useHashRoute'
import { useMediaQuery } from '../lib/useMediaQuery'

// หน้าเพลง 1 เพลง (SPEC 4): Key + Capo บนหัว (ปุ่มเดียว แตะแล้วแก้ได้ทั้งคู่) แล้วแบ่งเป็นแท็บ
// เนื้อเพลง (ลายมือ) / โน้ต (พิมพ์) / คอร์ด / เสียงร้อง / ไอเดีย (คลิปที่ผูก)
// จอกว้าง (ไอแพดแนวนอน, คอม) = เนื้อเพลงอยู่ซ้ายตลอด แท็บอื่นอยู่ขวา เขียนเนื้อไปดูคอร์ดไปได้
const TABS = [
  ['lyrics', 'เนื้อเพลง'],
  ['notes', 'โน้ต'],
  ['chords', 'คอร์ด'],
  ['vocals', 'เสียงร้อง'],
  ['ideas', 'ไอเดีย'],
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
        <EmptyState title="เปิดเพลงนี้ไม่ได้">เพลงนี้ถูกลบไปแล้ว (กู้คืนได้จากถังขยะในหน้าเพลง) หรือยังซิงก์มาไม่ถึงเครื่องนี้</EmptyState>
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
          <>
            <button onClick={() => setKeyOpen(true)} aria-label="ตั้ง Key และ Capo" className="btn btn-sm shrink-0 bg-neutral-900">
              {project.key ? <KeyChip value={project.key} className="-ml-1" /> : <span className="text-neutral-300">ตั้ง Key</span>}
              {project.capo > 0 && <span className="text-neutral-300">capo {project.capo}</span>}
            </button>
            <button onClick={() => setMenuOpen(true)} className="icon-btn -mr-2" aria-label="ตัวเลือกเพลง">
              <Icon name="more" />
            </button>
          </>
        }
      />

      <div className={`flex min-h-0 flex-1 ${wide ? 'gap-6 px-6' : 'flex-col'}`}>
        {wide && (
          <main className="min-h-0 flex-[3] overflow-y-auto pb-8">
            <HandwritingPages key={id} value={project.handwriting} onChange={saveHandwriting} />
          </main>
        )}

        <div className={`flex min-h-0 flex-col ${wide ? 'flex-[2]' : 'flex-1'}`}>
          <div className={`shrink-0 pb-3 ${wide ? '' : 'px-4'}`}>
            <Segmented tabs label="ส่วนของเพลง" options={sideTabs} value={currentTab} onChange={setTab} />
          </div>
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
          onPick={(key) => updateProject(id, { key })}
          onCapo={(capo) => updateProject(id, { capo })}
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
              className="menu-row"
            >
              <Icon name="transpose" />
              เปลี่ยนคีย์เพลง (ร้องแล้วสูงหรือต่ำไป)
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
              className="menu-row"
            >
              <Icon name={copied === 'ok' ? 'check' : 'copy'} />
              {copied === 'ok' ? 'คัดลอกแล้ว' : copied === 'fail' ? 'คัดลอกไม่ได้ (เบราว์เซอร์ไม่ให้)' : 'คัดลอกเพลงเป็นข้อความ (Key, คอร์ด, โน้ต)'}
            </button>
              {[
                [false, 'image', 'บันทึกเนื้อเพลงเป็นรูป'],
                [true, 'print', 'บันทึกเป็นรูปพื้นขาว (ไว้พิมพ์)'],
              ].map(([light, icon, label]) => (
                <button
                  key={label}
                  onClick={async () => {
                    const song = await latestSong()
                    const blob = await pageImage(song?.handwriting ?? project.handwriting, { light })
                    await shareOrDownload(new File([blob], `${safeName(project.title)}${light ? ' (พื้นขาว)' : ''}.png`, { type: 'image/png' }))
                  }}
                  className="menu-row"
                >
                  <Icon name={icon} />
                  {label}
                </button>
              ))}
            <button
              onClick={async () => {
                const sure = await askConfirm({ title: `ลบเพลง "${project.title}"?`, detail: 'กู้คืนได้จากถังขยะในหน้าเพลง', action: 'ลบเพลง' })
                if (!sure) return
                deleteProject(id)
                goBack('#/projects')
              }}
              className="menu-row text-red-400"
            >
              <Icon name="trash" />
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
// รวม capo ไว้แผ่นเดียวกัน เพราะเป็นเรื่องเดียวกัน (ท่าที่จับ + capo = เสียงจริง)
function ProjectKeySheet({ project, onPick, onCapo, onClose }) {
  const linked = useLiveQuery(() => getLinkedClips(project.id), [project.id])
  const suggestions = [...new Set((linked ?? []).map((clip) => clip.key).filter(Boolean))]
  return (
    <KeyPickerSheet value={project.key} suggestions={suggestions} onPick={onPick} onClose={onClose}>
      <CapoPicker value={project.capo ?? 0} onChange={onCapo} />
    </KeyPickerSheet>
  )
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
      placeholder="จดเนื้อหรือไอเดียสั้นๆ ตรงนี้"
      aria-label="โน้ต"
      className="block h-full min-h-64 w-full resize-none rounded-2xl bg-neutral-900 p-4 leading-relaxed outline-none ring-inset placeholder:text-neutral-500 focus:ring-2 focus:ring-neutral-600"
    />
  )
}
