// ชนิดไฟล์เสียง + ส่งไฟล์ออกจากแอป (แชร์ / บันทึก)

// 'audio/mp4;codecs=mp4a.40.2' → 'audio/mp4'
// bucket รับแค่ audio/* ส่วน codecs ต่อท้ายอาจทำให้ไม่ผ่าน เลยตัดออกตอนอัป
export const baseType = (mimeType) => (mimeType || 'audio/webm').split(';')[0].trim()

export function fileExtension(mimeType) {
  const type = baseType(mimeType)
  if (type === 'audio/mp4') return 'm4a'
  if (type === 'audio/webm') return 'webm'
  if (type === 'audio/ogg') return 'ogg'
  if (type === 'audio/wav') return 'wav'
  return 'audio'
}

// ชื่อไฟล์ที่ระบบไหนก็รับ (ตัด / : ฯลฯ ออก)
const safeName = (name) => name.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'clip'

// ส่งไฟล์เสียงออกไปที่อื่น เช่นอัปขึ้น vocalremover.org หรือส่งให้เพื่อน
// มือถือ: เปิดแผ่นแชร์ของระบบ (LINE, Files, Drive, ...) / คอม หรือเครื่องที่แชร์ไฟล์ไม่ได้: ดาวน์โหลดเป็นไฟล์
// คืน 'shared' | 'downloaded' | 'cancelled'
export async function shareAudioFile(blob, { name, mimeType }) {
  const file = new File([blob], `${safeName(name)}.${fileExtension(mimeType)}`, { type: baseType(mimeType) })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name })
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
