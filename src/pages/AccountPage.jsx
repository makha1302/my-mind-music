import { useEffect, useState } from 'react'
import BackupSection from '../components/BackupSection'
import Icon from '../components/Icon'
import PageHeader from '../components/PageHeader'
import Segmented from '../components/Segmented'
import SyncStatus from '../components/SyncStatus'
import { getStorageInfo } from '../lib/storage'
import { supabase } from '../lib/supabase'
import { setTheme, useThemeChoice } from '../lib/theme'
import { navigate } from '../lib/useHashRoute'
import { useSession } from '../lib/useSession'

// แปลง error จาก Supabase เป็นข้อความที่อ่านรู้เรื่อง
function loginErrorMessage(error) {
  if (error.code === 'invalid_credentials') return 'อีเมลหรือรหัสผ่านไม่ถูกต้อง'
  if (!navigator.onLine || error.name === 'AuthRetryableFetchError') {
    return 'ไม่มีเน็ต — ล็อกอินครั้งแรกต้องต่อเน็ตก่อน หลังจากนั้นใช้ออฟไลน์ได้'
  }
  return error.message
}

// #/account — ยังไม่ล็อกอิน = ฟอร์ม, ล็อกอินแล้ว = อีเมล + ปุ่มออกจากระบบ
export default function AccountPage() {
  const session = useSession()

  return (
    <>
      <PageHeader title="บัญชี" />
      <main className="min-h-0 flex-1 overflow-y-auto px-4 pb-8 md:px-6">
        {/* จอกว้าง = 2 คอลัมน์ (columns = กล่องสั้นยาวไม่เท่ากันเรียงชิดกันได้ ไม่โหว่) */}
        <div className="max-w-4xl gap-3 *:mb-3 *:break-inside-avoid md:columns-2">
        {!supabase && (
          <p className="panel p-4 text-sm text-neutral-300">
            ยังไม่ได้ตั้งค่า Supabase (ไม่มี VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY) อัดเสียงในเครื่องได้ปกติ แต่ยังซิงก์ไม่ได้
          </p>
        )}
        {supabase && session === null && <LoginForm />}
        {session && <SignedIn email={session.user.email} />}
        {supabase && <SyncStatus />}
        <ThemePicker />
        <StorageStatus />
        <BackupSection />
          <div className="flex flex-col gap-2">
            {[
              ['#/help', 'help', 'วิธีใช้แอป'],
              ['#/lab', 'flask', 'ห้องทดลอง BPM/Key'],
            ].map(([hash, icon, label]) => (
              <button key={hash} onClick={() => navigate(hash)} className="menu-row bg-neutral-900 ring-1 ring-neutral-800">
                <Icon name={icon} />
                <span className="flex-1">{label}</span>
                <Icon name="right" className="size-4 text-neutral-500" />
              </button>
            ))}
          </div>
        </div>
      </main>
    </>
  )
}

// สีของแอป (จำแยกแต่ละเครื่อง เช่น ไอแพดสว่าง มือถือมืด)
function ThemePicker() {
  const choice = useThemeChoice()
  return (
    <section className="panel p-4">
      <h2 className="mb-2 font-semibold">สีของแอป</h2>
      <Segmented
        label="สีของแอป"
        options={[
          ['light', 'สว่าง'],
          ['dark', 'น้ำตาลเข้ม'],
          ['auto', 'ตามเครื่อง'],
        ]}
        value={choice}
        onChange={setTheme}
      />
    </section>
  )
}

function LoginForm() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    // สำเร็จแล้วไม่ต้องทำอะไร useSession จะเปลี่ยนหน้าเป็น "ล็อกอินแล้ว" เอง
    if (error) setError(loginErrorMessage(error))
    setBusy(false)
  }

  return (
    <form onSubmit={handleSubmit} className="panel flex flex-col gap-3 p-4">
      <div>
        <h2 className="font-semibold">ล็อกอิน</h2>
        <p className="mt-1 text-sm text-neutral-300">ของในเครื่องนี้จะขึ้นคลาวด์และไปโผล่ในเครื่องอื่นด้วย ไม่ล็อกอินก็อัดเสียงได้ปกติ</p>
      </div>
      {/* autoComplete ช่วยให้ตัวจัดการรหัสผ่านของมือถือกรอกให้ได้ */}
      <input
        type="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        placeholder="อีเมล"
        aria-label="อีเมล"
        autoComplete="username"
        required
        className="field"
      />
      <input
        type="password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        placeholder="รหัสผ่าน"
        aria-label="รหัสผ่าน"
        autoComplete="current-password"
        required
        className="field"
      />
      <button disabled={busy} className="btn btn-primary">
        {busy ? 'กำลังล็อกอิน...' : 'ล็อกอิน'}
      </button>
      {error && (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      )}
    </form>
  )
}

// ข้อมูลในเครื่องปลอดภัยไหม (ได้สิทธิ์เก็บถาวรหรือยัง) + ใช้พื้นที่ไปเท่าไหร่
function StorageStatus() {
  const [info, setInfo] = useState(null)

  useEffect(() => {
    getStorageInfo().then(setInfo)
  }, [])

  if (!info) return null
  return (
    <section className="panel flex flex-col gap-1 p-4 text-sm">
      <h2 className="text-base font-semibold">ข้อมูลในเครื่องนี้</h2>
      {info.persisted ? (
        <p className="flex items-center gap-1.5 text-neutral-300">
          <Icon name="check" className="size-4" />
          ปลอดภัย เบราว์เซอร์จะไม่ลบทิ้งเอง
        </p>
      ) : (
        <p className="text-amber-400">อาจถูกลบถ้าเครื่องเต็ม ติดตั้งแอปลงหน้าจอโฮมช่วยได้</p>
      )}
      {info.usageMB != null && <p className="text-neutral-400">ใช้พื้นที่ไป {info.usageMB.toFixed(1)} MB</p>}
    </section>
  )
}

function SignedIn({ email }) {
  return (
    <section className="panel flex flex-col gap-3 p-4">
      <div>
        <h2 className="label">ล็อกอินอยู่ในชื่อ</h2>
        <p className="truncate font-semibold">{email}</p>
      </div>
      <button
        // scope 'local' = ออกจากระบบเฉพาะเครื่องนี้ และทำได้แม้ไม่มีเน็ต
        onClick={() => supabase.auth.signOut({ scope: 'local' })}
        className="btn"
      >
        ออกจากระบบ
      </button>
      <p className="text-sm text-neutral-400">ออกแล้วคลิปในเครื่องยังอยู่ครบ</p>
    </section>
  )
}
