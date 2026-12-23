import { useSyncExternalStore } from 'react'

// ธีม: 'light' = ขาวนวล (ค่าเริ่มต้น), 'dark' = น้ำตาลเข้ม, 'auto' = ตามเครื่อง — จำแยกแต่ละเครื่อง
// ตัวสีอยู่ใน src/index.css (:root / :root[data-theme='dark'])
// ตอนเปิดแอป สคริปต์สั้นๆ ใน index.html ใส่ data-theme ให้ก่อนวาดจอแรก (ไม่งั้นธีมมืดจะแวบขาว) ใช้ key เดียวกันนี้
const KEY = 'theme'
const BAR = { light: '#faf8f4', dark: '#1e1511' } // = neutral-950 ของแต่ละธีม (แถบบนของแอนดรอยด์)
const listeners = new Set()
const system = globalThis.matchMedia?.('(prefers-color-scheme: dark)')

function read() {
  try {
    const saved = localStorage.getItem(KEY)
    return saved === 'dark' || saved === 'auto' ? saved : 'light'
  } catch {
    return 'light'
  }
}

let choice = read()
const resolve = () => (choice === 'auto' ? (system?.matches ? 'dark' : 'light') : choice)

function apply() {
  document.documentElement.dataset.theme = resolve()
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[resolve()])
  for (const listener of listeners) listener()
}

export function startTheme() {
  apply()
  system?.addEventListener?.('change', apply)
}

export function setTheme(next) {
  choice = next
  try {
    localStorage.setItem(KEY, next)
  } catch {
    // จำไม่ได้ก็ไม่เป็นไร
  }
  apply()
}

const subscribe = (listener) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const useThemeChoice = () => useSyncExternalStore(subscribe, () => choice)
// 'light' | 'dark' ที่ใช้จริงตอนนี้ (ไว้เลือกสีกระดาษให้ canvas ซึ่งใช้ตัวแปร CSS ไม่ได้)
export const useTheme = () => useSyncExternalStore(subscribe, resolve)
