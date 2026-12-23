import { useRef, useState } from 'react'
import { shareOrDownload } from '../lib/audioFile'
import { buildBackup, estimateBackupMB, restoreBackup } from '../lib/backup'
import { askConfirm } from '../lib/confirm'
import Icon from './Icon'

// เกินนี้เตือนก่อน: ไฟล์ทั้งก้อนต้องสร้างในหน่วยความจำ มือถือบางเครื่องอาจค้าง
const LARGE_MB = 150

// หน้าบัญชี → สำรองข้อมูล: ได้ไฟล์ .zip เดียวที่มีทุกอย่าง / กู้คืนจากไฟล์นั้น
export default function BackupSection() {
  const [includeCloudOnly, setIncludeCloudOnly] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const inputRef = useRef(null)

  async function exportBackup() {
    const estimate = await estimateBackupMB()
    if (estimate > LARGE_MB) {
      const sure = await askConfirm({
        title: `ไฟล์จะใหญ่ประมาณ ${Math.round(estimate)} MB`,
        detail: 'บนมือถืออาจช้าหรือค้าง ทำบนคอมจะชัวร์กว่า',
        action: 'สำรองต่อ',
        danger: false,
      })
      if (!sure) return
    }
    setBusy(true)
    setMessage('กำลังเตรียม...')
    try {
      const { file, counts, missingAudio } = await buildBackup({ includeCloudOnly, onProgress: setMessage })
      const result = await shareOrDownload(file)
      const size = (file.size / 1024 / 1024).toFixed(1)
      const summary = `${counts.clips} คลิป, ${counts.folders} โฟลเดอร์, ${counts.projects} เพลง, ไฟล์เสียง ${counts.audio} ไฟล์ (${size} MB)`
      const missing = missingAudio ? ` · ไม่รวม ${missingAudio} ไฟล์เสียงที่อยู่บนคลาวด์อย่างเดียว` : ''
      setMessage(result === 'cancelled' ? 'ยกเลิกแล้ว' : `สำรองแล้ว: ${summary}${missing}`)
    } catch (error) {
      setMessage(`สำรองไม่สำเร็จ: ${error.message}`)
    } finally {
      setBusy(false)
    }
  }

  async function importBackup(event) {
    const file = event.target.files[0]
    event.target.value = ''
    if (!file) return
    const sure = await askConfirm({
      title: `กู้คืนจาก "${file.name}"?`,
      detail: 'ของในเครื่องไม่ถูกลบ และอันที่ใหม่กว่าในเครื่องจะไม่ถูกทับ',
      action: 'กู้คืน',
      danger: false,
    })
    if (!sure) return
    setBusy(true)
    setMessage('กำลังกู้คืน...')
    try {
      const { restored, audio } = await restoreBackup(file)
      const total = Object.values(restored).reduce((sum, n) => sum + n, 0)
      setMessage(`กู้คืน ${total} รายการ + ไฟล์เสียง ${audio} ไฟล์ จะซิงก์ขึ้นคลาวด์เองเมื่อล็อกอินและมีเน็ต`)
    } catch (error) {
      setMessage(`กู้คืนไม่สำเร็จ: ${error.message}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="panel p-4 text-sm">
      <h2 className="text-base font-semibold">สำรองข้อมูล</h2>
      <p className="mt-1 text-neutral-300">ได้ไฟล์ .zip เดียว มีคลิป โฟลเดอร์ เพลง คอร์ด ลายมือ และไฟล์เสียง เก็บไว้ใน Drive หรือ Files กันเหนียว</p>
      <label className="mt-2 flex min-h-11 items-center gap-3 text-neutral-300">
        <input type="checkbox" checked={includeCloudOnly} onChange={(event) => setIncludeCloudOnly(event.target.checked)} className="size-5 shrink-0 accent-neutral-100" />
        รวมไฟล์เสียงที่อยู่บนคลาวด์อย่างเดียวด้วย (ช้ากว่า ใช้เน็ต)
      </label>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button onClick={exportBackup} disabled={busy} className="btn">
          <Icon name="download" />
          สำรองข้อมูล
        </button>
        <button onClick={() => inputRef.current.click()} disabled={busy} className="btn">
          <Icon name="upload" />
          กู้คืนจากไฟล์
        </button>
      </div>
      <input ref={inputRef} type="file" accept=".zip,application/zip" hidden onChange={importBackup} />
      {message && (
        <p role="status" className="mt-3 text-neutral-300">
          {message}
        </p>
      )}
    </section>
  )
}
