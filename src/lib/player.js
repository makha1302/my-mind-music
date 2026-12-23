import { announcePlay, whenOtherPlays } from './playback.js'

// ตัวเล่นเสียงของรายการหนึ่งๆ (คลิปในห้องไอเดีย / เสียงร้องในเพลง) เล่นทีละอัน กดอันใหม่อันเก่าหยุดเอง
// อยู่นอก React ทั้งหมด หน้าจอแค่อ่านสถานะ (ดู usePlayer.js)
// load(item) = ขอไฟล์เสียง (Blob) โยน Error ที่มีข้อความอ่านรู้เรื่องถ้าไม่ได้
export function createPlayer(load) {
  const audio = new Audio()
  const listeners = new Set()
  // position = วินาทีที่เล่นอยู่ / notice = { id, text } ข้อความใต้แถว เช่น "ต้องต่อเน็ตก่อน"
  let state = { playingId: null, loadingId: null, position: 0, notice: null }
  let url = null
  // เลขคิว: กดอันอื่น/ออกจากหน้าระหว่างรอโหลด → ของที่โหลดเสร็จทีหลังต้องไม่ดังขึ้นมาเอง
  let request = 0

  function set(changes) {
    state = { ...state, ...changes }
    listeners.forEach((listener) => listener())
  }

  function stop() {
    request++
    audio.pause()
    if (state.playingId != null || state.loadingId != null) set({ playingId: null, loadingId: null })
  }

  audio.addEventListener('ended', () => set({ playingId: null }))
  audio.addEventListener('timeupdate', () => {
    if (state.playingId != null) set({ position: audio.currentTime })
  })

  async function toggle(item) {
    const wasPlaying = state.playingId === item.id
    stop()
    set({ notice: null })
    if (wasPlaying) return

    const mine = ++request
    // โชว์ "กำลังโหลด" เฉพาะที่รอนานจริง (ไฟล์ในเครื่องเปิดแทบทันที ไม่ต้องกะพริบ)
    const slow = setTimeout(() => mine === request && set({ loadingId: item.id }), 150)
    let blob
    try {
      blob = await load(item)
    } catch (error) {
      if (mine === request) set({ loadingId: null, notice: { id: item.id, text: error.message } })
      return
    } finally {
      clearTimeout(slow)
    }
    if (mine !== request) return

    if (url) URL.revokeObjectURL(url)
    url = URL.createObjectURL(blob)
    audio.src = url
    announcePlay(audio)
    set({ playingId: item.id, loadingId: null, position: 0 })
    try {
      await audio.play()
    } catch (error) {
      // กดหยุด/กดอันอื่นก่อนเสียงจะเริ่ม = ไม่ใช่ปัญหา
      if (mine !== request) return
      // Safari ไม่ยอมเล่นถ้ารอโหลดนานจนไม่นับว่าเป็นการแตะของผู้ใช้แล้ว ไฟล์อยู่ในเครื่องแล้ว แตะอีกทีเล่นได้เลย
      const text = error.name === 'NotAllowedError' ? 'โหลดเสร็จแล้ว แตะอีกครั้งเพื่อฟัง' : 'เล่นไฟล์นี้ไม่ได้ (เครื่องนี้อาจไม่รองรับไฟล์ชนิดนี้)'
      set({ playingId: null, notice: { id: item.id, text } })
    }
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    toggle,
    stop,
    seek(seconds) {
      audio.currentTime = seconds
      set({ position: seconds })
    },
    // เวลาจริงตอนนี้ (ละเอียดกว่า position ซึ่งอัปเดตราว 4 ครั้ง/วินาที) ไว้เลื่อนหัวอ่านให้ลื่น
    time: () => audio.currentTime,
    setNotice: (notice) => set({ notice }),
    // ของที่กำลังเล่นไม่อยู่ในรายการแล้ว (ถูกลบ/ย้ายโฟลเดอร์/เลิกผูก) → หยุด ไม่งั้นเสียงดังต่อโดยไม่มีปุ่มให้กดหยุด
    keepOnly(items) {
      const id = state.playingId ?? state.loadingId
      if (id != null && !items.some((item) => item.id === id)) stop()
    },
    // ผูกกับหน้าจอ: ตัวเล่นอื่นเริ่มเล่น = เราหยุด / คืนฟังก์ชันเลิกใช้ (หยุด + คืนหน่วยความจำของไฟล์)
    attach() {
      const stopListening = whenOtherPlays(audio, stop)
      return () => {
        stopListening()
        stop()
        if (url) URL.revokeObjectURL(url)
        url = null
      }
    },
  }
}
