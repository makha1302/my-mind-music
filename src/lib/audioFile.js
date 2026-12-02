// ชนิดไฟล์เสียง + ส่งไฟล์ออกจากแอป (แชร์ / บันทึก)

// 'audio/mp4;codecs=mp4a.40.2' → 'audio/mp4'
// bucket รับแค่ audio/* ส่วน codecs ต่อท้ายอาจทำให้ไม่ผ่าน เลยตัดออกตอนอัป
export const baseType = (mimeType) => (mimeType || 'audio/webm').split(';')[0].trim()

const EXTENSIONS = {
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/m4a': 'm4a',
  'audio/aac': 'aac',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/wave': 'wav',
  'audio/flac': 'flac',
}

export function fileExtension(mimeType) {
  return EXTENSIONS[baseType(mimeType)] ?? 'audio'
}

// ไฟล์จากเครื่องบางทีไม่บอกชนิด (หรือบอกแปลกๆ) เดาจากนามสกุลแทน
const BY_EXTENSION = {
  m4a: 'audio/mp4',
  mp4: 'audio/mp4',
  aac: 'audio/aac',
  mp3: 'audio/mpeg',
  webm: 'audio/webm',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  opus: 'audio/ogg',
  wav: 'audio/wav',
  flac: 'audio/flac',
}

export function guessAudioType(file) {
  if (file.type?.startsWith('audio/')) return file.type
  const extension = file.name.split('.').pop()?.toLowerCase()
  return BY_EXTENSION[extension] ?? null
}

// ความยาวไฟล์เสียง (วินาที): อ่านจาก <audio> ก่อน ถ้าไฟล์ไม่บอก (webm บางไฟล์) ถอดไฟล์นับเอง
export async function audioDuration(blob) {
  const fromElement = await new Promise((resolve) => {
    const audio = new Audio()
    const url = URL.createObjectURL(blob)
    const done = (value) => {
      URL.revokeObjectURL(url)
      resolve(value)
    }
    // บางไฟล์ไม่ยิง event อะไรเลย รอไม่เกิน 5 วินาทีแล้วไปถอดไฟล์แทน
    const timer = setTimeout(() => done(NaN), 5000)
    audio.preload = 'metadata'
    audio.onloadedmetadata = () => {
      clearTimeout(timer)
      done(audio.duration)
    }
    audio.onerror = () => {
      clearTimeout(timer)
      done(NaN)
    }
    audio.src = url
  })
  if (Number.isFinite(fromElement) && fromElement > 0) return fromElement
  try {
    const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext
    const buffer = await new Offline(1, 1, 22050).decodeAudioData(await blob.arrayBuffer())
    return buffer.duration
  } catch {
    return 0
  }
}

// ชื่อไฟล์ที่ระบบไหนก็รับ (ตัด / : ฯลฯ ออก)
// ชื่อไฟล์ที่ทุกระบบรับ (ชื่อเพลงมี : / ฯลฯ ได้ เช่น "เพลงใหม่ 2026-12-03 02:17")
export const safeName = (name) => name.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'clip'

// ส่งไฟล์เสียงออกไปที่อื่น เช่นอัปขึ้น vocalremover.org หรือส่งให้เพื่อน
// มือถือ: เปิดแผ่นแชร์ของระบบ (LINE, Files, Drive, ...) / คอม หรือเครื่องที่แชร์ไฟล์ไม่ได้: ดาวน์โหลดเป็นไฟล์
// คืน 'shared' | 'downloaded' | 'cancelled'
export function shareAudioFile(blob, { name, mimeType }) {
  const file = new File([blob], `${safeName(name)}.${fileExtension(mimeType)}`, { type: baseType(mimeType) })
  return shareOrDownload(file, name)
}

// ส่งไฟล์อะไรก็ได้ออกจากแอป (ใช้กับไฟล์สำรองข้อมูลด้วย)
export async function shareOrDownload(file, title = file.name) {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title })
      return 'shared'
    } catch (error) {
      if (error.name === 'AbortError') return 'cancelled'
      // แชร์ไม่ได้ด้วยเหตุผลอื่น → ดาวน์โหลดแทน
    }
  }
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return 'downloaded'
}
