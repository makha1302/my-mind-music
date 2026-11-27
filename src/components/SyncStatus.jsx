import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { db } from '../lib/db'
import { syncNow, useSyncStatus } from '../lib/sync'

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
    <div className="mt-8 border-t border-neutral-900 pt-4 text-sm">
      <div className="flex items-center justify-between">
        <p className="text-neutral-500">การซิงก์</p>
        <button
          onClick={() => syncNow()}
          disabled={status.running}
          className="rounded-full bg-neutral-800 px-3 py-1.5 active:bg-neutral-700 disabled:opacity-50"
        >
          {status.running ? 'กำลังซิงก์...' : 'ซิงก์ตอนนี้'}
        </button>
      </div>
      <p className="mt-1">
        {status.lastSyncedAt ? `ซิงก์ล่าสุด ${timeAgo(status.lastSyncedAt, now)}` : 'ยังไม่เคยซิงก์ในเครื่องนี้'}
      </p>
      <p className={pending?.length ? 'text-amber-400' : 'text-neutral-500'}>
        {pending?.length ? `รอขึ้นคลาวด์: ${pending.join(', ')}` : 'ทุกอย่างขึ้นคลาวด์แล้ว ✓'}
      </p>
      {status.skipped === 'offline' && <p className="text-neutral-500">ไม่มีเน็ต — มีเน็ตเมื่อไหร่จะซิงก์เอง</p>}
      {status.skipped === 'signedOut' && <p className="text-neutral-500">ยังไม่ได้ล็อกอิน — ของจะรออยู่ในเครื่อง</p>}
      {status.rowErrors > 0 && (
        <p className="text-amber-400">รอบล่าสุดส่งไม่สำเร็จ {status.rowErrors} รายการ จะลองใหม่รอบหน้า</p>
      )}
      {status.lastError && <p className="text-red-400">ซิงก์ไม่สำเร็จ: {status.lastError}</p>}
      {songwritingMissing && (
        <p className="mt-2 rounded-lg bg-amber-950 p-3 text-amber-200">
          ห้องแต่งเพลงยังไม่ซิงก์ข้ามเครื่อง: ต้องรันไฟล์ <code>supabase/migrations/0002_songwriting_room.sql</code> ใน Supabase → SQL Editor ก่อน
          (ระหว่างนี้เพลงเก็บในเครื่องนี้อย่างเดียว)
        </p>
      )}
    </div>
  )
}
