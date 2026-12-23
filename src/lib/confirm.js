// กล่องถามก่อนทำของที่ย้อนยาก (ลบคลิป/โฟลเดอร์/เพลง) แทนกล่องของเบราว์เซอร์
// ใช้: if (!(await askConfirm({ title: 'ลบคลิปนี้?', detail: '...', action: 'ลบคลิป' }))) return
// ตัวกล่องจริงวาดโดย <ConfirmDialog /> ใน App (มีที่เดียว)
let show = null

export function registerConfirm(handler) {
  show = handler
  return () => {
    if (show === handler) show = null
  }
}

export function askConfirm(options) {
  // เผื่อกล่องยังไม่พร้อม ใช้ของเบราว์เซอร์แทน ดีกว่าทำไปเลยโดยไม่ถาม
  if (!show) return Promise.resolve(window.confirm([options.title, options.detail].filter(Boolean).join('\n')))
  return new Promise((resolve) => show({ ...options, resolve }))
}
