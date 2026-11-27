import { useRef, useState } from 'react'
import { importAudioFiles } from '../lib/ideas'

// ปุ่มนำเข้าไฟล์เสียงจากเครื่อง (เลือกได้หลายไฟล์)
// folderId = นำเข้าโฟลเดอร์นี้ / ไม่ส่ง = สร้างโฟลเดอร์ "นำเข้า วันเวลา" ให้ แล้ว onDone({ folderId, ... })
export default function ImportAudioButton({ folderId, onDone, label = 'นำเข้าไฟล์เสียง', className = '' }) {
  const inputRef = useRef(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function handleFiles(event) {
    const files = [...event.target.files]
    event.target.value = '' // เลือกไฟล์เดิมซ้ำได้
    if (files.length === 0) return
    setBusy(true)
    setMessage('')
    try {
      const result = await importAudioFiles(files, { folderId })
      const parts = []
      if (result.imported) parts.push(`นำเข้า ${result.imported} ไฟล์แล้ว`)
      if (result.skipped.length) {
        parts.push(`ข้าม ${result.skipped.length} ไฟล์ (${result.skipped.map((s) => `${s.name}: ${s.reason}`).join(', ')})`)
      }
      setMessage(parts.join(' · '))
      if (result.imported) onDone?.(result)
    } catch (error) {
      setMessage(`นำเข้าไม่สำเร็จ: ${error.message}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <input ref={inputRef} type="file" accept="audio/*,.m4a,.mp3,.wav,.aac,.ogg,.webm,.flac" multiple hidden onChange={handleFiles} />
      <button
        onClick={() => inputRef.current.click()}
        disabled={busy}
        className={`rounded-full bg-neutral-800 px-4 py-2 text-sm active:bg-neutral-700 disabled:opacity-50 ${className}`}
      >
        {busy ? 'กำลังนำเข้า...' : `⬆️ ${label}`}
      </button>
      {message && <p className="text-xs text-neutral-400">{message}</p>}
    </div>
  )
}
