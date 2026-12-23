import { useEffect, useState, useSyncExternalStore } from 'react'
import { db } from './db'
import { createPlayer } from './player'
import { downloadAudio } from './sync'

// ไฟล์เสียงในเครื่อง ถ้าไม่มี (อัดจากเครื่องอื่น) โหลดจากคลาวด์แล้วเก็บไว้
// bucket: 'idea-clips' (คลิป) หรือ 'project-vocals' (เสียงร้อง)
export async function loadAudio(item, bucket) {
  const row = await db.audio.get(item.id)
  if (row) return row.blob
  if (!navigator.onLine) throw new Error('ต้องต่อเน็ตก่อนฟังครั้งแรก (ไฟล์ยังไม่ได้โหลดลงเครื่อง)')
  try {
    return await downloadAudio(item, bucket)
  } catch (error) {
    console.warn('โหลดไฟล์เสียงไม่สำเร็จ', item.id, error)
    throw new Error('โหลดไฟล์เสียงไม่สำเร็จ ลองใหม่อีกที')
  }
}

// ตัวเล่นเสียงของรายการ items (undefined = ยังโหลดรายการไม่เสร็จ)
// คืน [สถานะ { playingId, loadingId, position, notice }, ตัวเล่น { toggle, seek, time, ... }]
export function usePlayer(items, bucket) {
  const [player] = useState(() => createPlayer((item) => loadAudio(item, bucket)))
  const state = useSyncExternalStore(player.subscribe, player.getState)
  useEffect(() => player.attach(), [player])
  useEffect(() => {
    if (items) player.keepOnly(items)
  }, [items, player])
  return [state, player]
}
