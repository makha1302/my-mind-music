import { useSyncExternalStore } from 'react'

// ตอนนี้เครื่องนี้กำลังอัดเสียงอยู่ไหม (recorder.js เป็นคนบอก)
// แถบเมนูใช้ซ่อนตัวเองระหว่างอัด (เผลอแตะ = เปลี่ยนหน้า = การอัดหยุด) และตัวทำคลื่นเสียงใช้หลบให้การอัดก่อน
let count = 0
const listeners = new Set()

export const isRecordingNow = () => count > 0

export function markRecording(active) {
  count = Math.max(0, count + (active ? 1 : -1))
  listeners.forEach((listener) => listener())
}

export function onRecordingChange(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useIsRecording() {
  return useSyncExternalStore(onRecordingChange, isRecordingNow)
}
