import { useIsRecording } from '../lib/recordingState'
import { supabase } from '../lib/supabase'
import { navigate } from '../lib/useHashRoute'
import { useSession } from '../lib/useSession'
import Icon from './Icon'

// เมนูหลัก: มือถือ = แถบล่างจอ (นิ้วโป้งถึง), ไอแพด/คอม = แถบซ้าย
// pages = หน้าไหนบ้างที่ถือว่าอยู่ในหมวดนี้ (เปิดโฟลเดอร์อยู่ ไฟที่ "โฟลเดอร์" ก็ยังติด)
const ITEMS = [
  { hash: '#/', icon: 'mic', label: 'ไอเดีย', pages: [undefined] },
  { hash: '#/folders', icon: 'folder', label: 'โฟลเดอร์', pages: ['folders', 'folder'] },
  { hash: '#/projects', icon: 'song', label: 'เพลง', pages: ['projects'] },
  { hash: '#/chords', icon: 'chord', label: 'คอร์ด', pages: ['chords'] },
  { hash: '#/account', icon: 'user', label: 'บัญชี', pages: ['account', 'lab', 'help'] },
]

export default function NavBar({ page }) {
  // ระหว่างอัด กดเมนูไม่ได้: เปลี่ยนหน้า = การอัดหยุด และแถบนี้อยู่ใกล้ปุ่มอัดพอที่จะเผลอโดน
  const recording = useIsRecording()
  const session = useSession()
  const needsLogin = supabase && session === null

  return (
    <nav
      aria-label="เมนูหลัก"
      inert={recording}
      className={`order-last flex shrink-0 border-t border-neutral-800 px-1 pb-[env(safe-area-inset-bottom)] transition-opacity md:order-first md:w-20 md:flex-col md:gap-1 md:border-t-0 md:border-r md:px-2 md:pt-[max(1rem,env(safe-area-inset-top))] md:pl-[max(0.5rem,env(safe-area-inset-left))] ${recording ? 'opacity-25' : ''}`}
    >
      {ITEMS.map(({ hash, icon, label, pages }) => {
        const active = pages.includes(page)
        return (
          <button
            key={hash}
            onClick={() => navigate(hash)}
            aria-current={active ? 'page' : undefined}
            aria-label={icon === 'user' && needsLogin ? 'บัญชี (ยังไม่ได้ล็อกอิน)' : undefined}
            className={`relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-xs active:bg-neutral-800 md:min-h-16 md:flex-none md:last:mt-auto md:last:mb-4 ${
              active ? 'font-semibold text-neutral-100 md:bg-select md:text-on-select' : 'text-neutral-500'
            }`}
          >
            <span className="relative">
              <Icon name={icon} className="size-6" />
              {/* จุดเหลือง = ยังไม่ล็อกอิน คลิปจะยังไม่ขึ้นคลาวด์ */}
              {icon === 'user' && needsLogin && <span className="absolute -top-0.5 -right-1 size-2.5 rounded-full bg-amber-400 ring-2 ring-neutral-950" />}
            </span>
            {label}
          </button>
        )
      })}
    </nav>
  )
}
