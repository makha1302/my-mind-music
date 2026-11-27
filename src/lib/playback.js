// ให้มีเสียงเล่นทีละอันทั้งแอป: ตัวเล่นไหนเริ่มเล่น ประกาศออกไป ตัวอื่นที่ได้ยินจะหยุดเอง
// (รายการคลิปในตะกร้า, รายการ "จากเครื่องอื่น", ปุ่มเล่นในแผ่น BPM, เสียงร้องในโปรเจกต์ ฯลฯ)
const PLAY_EVENT = 'app:play'

export function announcePlay(audio) {
  window.dispatchEvent(new CustomEvent(PLAY_EVENT, { detail: audio }))
}

// เรียก onStop เมื่อมีตัวเล่นอื่นเริ่มเล่น คืนฟังก์ชันเลิกฟัง
export function whenOtherPlays(audio, onStop) {
  function listener(event) {
    if (event.detail === audio) return
    audio.pause()
    onStop()
  }
  window.addEventListener(PLAY_EVENT, listener)
  return () => window.removeEventListener(PLAY_EVENT, listener)
}
