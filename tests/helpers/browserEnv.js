// จำลองของที่มีในเบราว์เซอร์ให้ Node (ต้อง import ไฟล์นี้ก่อนโค้ดแอป)
// - IndexedDB ปลอม (fake-indexeddb) ให้ Dexie ใช้ได้
// - navigator.onLine = true (มีเน็ต)
// - localStorage แบบง่ายในหน่วยความจำ
import 'fake-indexeddb/auto'

Object.defineProperty(globalThis.navigator, 'onLine', { value: true, configurable: true })

const store = new Map()
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
    clear: () => store.clear(),
  },
})
