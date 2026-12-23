import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import ConfirmDialog from './components/ConfirmDialog'
import ErrorBoundary from './components/ErrorBoundary'
import NavBar from './components/NavBar'
import Toast from './components/Toast'
import UpdateBanner from './components/UpdateBanner'
import { checkForgottenBasket, rememberLeftApp } from './lib/forgottenBasket'
import { recoverUnfinishedClips } from './lib/recorder'
import { requestPersistentStorage } from './lib/storage'
import { startAutoSync } from './lib/sync'
import { useHashRoute } from './lib/useHashRoute'
import AccountPage from './pages/AccountPage'
import BasketPage from './pages/BasketPage'
import FolderPage from './pages/FolderPage'
import FoldersPage from './pages/FoldersPage'

// หน้าห้องแต่งเพลง / คอร์ด / ห้องทดลอง โหลดแยกไฟล์ตอนเปิดหน้านั้นครั้งแรก (lazy)
// หน้าอัดเสียงจะได้เปิดเร็ว ไม่ต้องรอโหลดโค้ดลายมือ/คอร์ดที่ยังไม่ได้ใช้
// ทุกไฟล์ยังถูกเก็บไว้ในเครื่องด้วย service worker เปิดตอนออฟไลน์ได้เหมือนเดิม
const ChordsPage = lazy(() => import('./pages/ChordsPage'))
const HelpPage = lazy(() => import('./pages/HelpPage'))
const LabPage = lazy(() => import('./pages/LabPage'))
const ProjectPage = lazy(() => import('./pages/ProjectPage'))
const ProjectsPage = lazy(() => import('./pages/ProjectsPage'))

// หน้าทั้งหมดตาม hash: "#/folder/abc" → page 'folder', param 'abc'
// key={param} = เปลี่ยนไปอีกโฟลเดอร์/โปรเจกต์แล้วเริ่มหน้าใหม่ ไม่เอา state ของอันเก่ามาปน
const PAGES = {
  folders: () => <FoldersPage />,
  folder: (param) => <FolderPage key={param} id={param} />,
  account: () => <AccountPage />,
  lab: () => <LabPage />,
  help: () => <HelpPage />,
  chords: () => <ChordsPage />,
  projects: () => <ProjectsPage />,
  project: (param) => <ProjectPage key={param} id={param} />,
}

export default function App() {
  const [page, param] = useHashRoute()
  const [toast, setToast] = useState(null)
  // useCallback = ฟังก์ชันเดิมทุกครั้งที่วาดใหม่ ไม่งั้นตัวจับเวลาใน Toast จะเริ่มนับใหม่ตลอด
  const closeToast = useCallback(() => setToast(null), [])

  useEffect(() => {
    async function checkBasket() {
      const folderName = await checkForgottenBasket()
      if (folderName) setToast(`ย้ายตะกร้าเก่าไป "${folderName}" แล้ว`)
    }

    // เปิดแอป: กู้คลิปค้างก่อน คลิปที่กู้ได้จะได้ไปกับตะกร้าด้วย แล้วค่อยเช็กว่าลืมกดหมดไอเดียไหม
    recoverUnfinishedClips().then(checkBasket)

    // ออกจากแอป = จดเวลา, กลับเข้าแอป = เช็กว่าออกไปนานเกินไหม
    function handleVisibility() {
      if (document.visibilityState === 'hidden') rememberLeftApp()
      else checkBasket()
    }
    document.addEventListener('visibilitychange', handleVisibility)
    // pagehide กันไว้อีกชั้น บางเครื่องปิดหน้าโดยไม่ส่ง visibilitychange
    window.addEventListener('pagehide', rememberLeftApp)
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('pagehide', rememberLeftApp)
    }
  }, [])

  // ซิงก์ขึ้นคลาวด์เองตอนเปิดแอป / ล็อกอิน / กลับเข้าแอป / เน็ตกลับมา
  useEffect(() => startAutoSync(), [])

  // ขอให้เบราว์เซอร์ไม่ลบข้อมูลในเครื่องทิ้งเอง (เรียกซ้ำได้ ถ้าได้แล้วก็แค่ตอบว่าได้)
  useEffect(() => {
    requestPersistentStorage()
  }, [])

  return (
    // h-dvh = สูงเท่าจอพอดี แต่ละหน้าให้ส่วน main เลื่อนได้ในตัว ส่วนหัวกับท้ายอยู่กับที่
    // เมนูหลัก: มือถืออยู่ล่าง จอกว้างอยู่ซ้าย / หน้าเพลงไม่มีเมนู เก็บที่ไว้ให้กระดาษเนื้อเพลง (กลับด้วยปุ่มย้อนกลับ)
    <div className="flex h-dvh flex-col bg-neutral-950 font-sans text-neutral-100 md:flex-row">
      {page !== 'project' && <NavBar page={PAGES[page] ? page : undefined} />}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {/* ไม่รู้จักหน้า (หรือ "#/") = หน้าตะกร้า */}
        {/* หน้าไหนพัง พังแค่หน้านั้น (ดู ErrorBoundary) */}
        <ErrorBoundary key={`${page}/${param}`}>
          <Suspense fallback={<p className="mt-16 text-center text-neutral-400">กำลังเปิด...</p>}>
            {PAGES[page]?.(param) ?? <BasketPage />}
          </Suspense>
        </ErrorBoundary>
      </div>

      {toast && <Toast message={toast} onClose={closeToast} />}
      <UpdateBanner />
      <ConfirmDialog />
    </div>
  )
}
