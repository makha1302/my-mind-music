import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { db } from '../lib/db'
import { syncNow, useSyncStatus } from '../lib/sync'
import Icon from './Icon'

// ตารางในเครื่องที่ซิงก์ + ป้ายที่โชว์ตอนนับของค้าง
const PENDING = [
  ['clips', 'คลิป'],
  ['folders', 'โฟลเดอร์'],
  ['projects', 'เพลง'],
  ['chordItems', 'คอร์ด'],
  ['vocals', 'เสียงร้อง'],
  ['projectIdeas', 'คลิปที่ผูก'],
]

// "3 นาทีที่แล้ว" แบบอ่านง่าย
function timeAgo(ms, now) {
  const seconds = Math.max(0, Math.round((now - ms) / 1000))
  if (seconds < 60) return 'เมื่อกี้'
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes} นาทีที่แล้ว`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} ชั่วโมงที่แล้ว`
  return new Date(ms).toLocaleString('th-TH')
}

// สถานะการซิงก์ในหน้าบัญชี: ซิงก์ล่าสุดเมื่อไหร่, อะไรยังค้างอยู่ในเครื่อง, ปัญหาที่ต้องแก้, ปุ่มซิงก์ตอนนี้
export default function SyncStatus() {
  const status = useSyncStatus()
  const [now, setNow] = useState(() => Date.now())
  const pending = useLiveQuery(async () => {
    const counts = []
    for (const [table, label] of PENDING) {
      const count = await db[table]
        .where('syncStatus')
        .equals('local')
        .filter((row) => row.status !== 'recording')
        .count()
      if (count) counts.push(`${label} ${count}`)
    }
    const deletions = await db.deletions.count()
    if (deletions) counts.push(`รอลบ ${deletions}`)
    return counts
  })

  // อัปเดต "x นาทีที่แล้ว" ทุก 30 วินาที
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])

  const songwritingMissing = status.missingTables.includes('projects')

  return (
    <section className="panel flex flex-col gap-1 p-4 text-sm">
      <div className="mb-1 flex items-center justify-between">
        <h2 className="text-base font-semibold">การซิงก์</h2>
        <button
          onClick={() => syncNow()}
          disabled={status.running}
          className="btn btn-sm"
        >
          <Icon name="sync" className="size-4" />
          {status.running ? 'กำลังซิงก์...' : 'ซิงก์ตอนนี้'}
        </button>
      </div>
      <p className="text-neutral-300">
        {status.lastSyncedAt ? `ซิงก์ล่าสุด ${timeAgo(status.lastSyncedAt, now)}` : 'ยังไม่เคยซิงก์ในเครื่องนี้'}
      </p>
      <p className={pending?.length ? 'text-amber-400' : 'text-neutral-400'}>
        {pending?.length ? `รอขึ้นคลาวด์: ${pending.join(', ')}` : 'ทุกอย่างขึ้นคลาวด์แล้ว'}
      </p>
      {status.skipped === 'offline' && <p className="text-neutral-400">ไม่มีเน็ต มีเน็ตเมื่อไหร่จะซิงก์เอง</p>}
      {status.skipped === 'signedOut' && <p className="text-neutral-400">ยังไม่ได้ล็อกอิน ของจะรออยู่ในเครื่อง</p>}
      {status.rowErrors > 0 && (
        <p className="text-amber-400">รอบล่าสุดส่งไม่สำเร็จ {status.rowErrors} รายการ จะลองใหม่รอบหน้า</p>
      )}
      {status.lastError && <p className="text-red-400">ซิงก์ไม่สำเร็จ: {status.lastError}</p>}
      {status.missingColumns.includes('projects') && (
        <p className="mt-2 rounded-xl bg-amber-400/10 p-3 break-words text-amber-200">
          BPM ของเพลงยังไม่ซิงก์ข้ามเครื่อง (อย่างอื่นซิงก์ปกติ): รันไฟล์ <code>supabase/migrations/0003_song_bpm.sql</code> ใน Supabase → SQL Editor
        </p>
      )}
      {songwritingMissing && (
        <p className="mt-2 rounded-xl bg-amber-400/10 p-3 break-words text-amber-200">
          ห้องแต่งเพลงยังไม่ซิงก์ข้ามเครื่อง: ต้องรันไฟล์ <code>supabase/migrations/0002_songwriting_room.sql</code> ใน Supabase → SQL Editor ก่อน
          (ระหว่างนี้เพลงเก็บในเครื่องนี้อย่างเดียว)
        </p>
      )}
    </section>
  )
}
