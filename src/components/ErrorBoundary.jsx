import { Component } from 'react'

// ถ้าหน้าไหนพังตอนวาด (บั๊กที่ยังไม่เจอ) ปกติ React จะล้างจอขาวทั้งแอป → อัดเสียงไม่ได้ไปด้วย
// ตัวนี้ครอบแต่ละหน้าไว้: พังแค่หน้านั้น โชว์ข้อความ + ปุ่มกลับหน้าแรก (อัดเสียงต่อได้ทันที)
// ใส่ key ตามหน้า (เช่น "project/abc") → เปลี่ยนหน้าแล้วเริ่มใหม่ ไม่ติดสถานะพังของหน้าเดิม
export default class ErrorBoundary extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('หน้านี้พัง', error, info?.componentStack)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    // ไฟล์ของหน้านี้โหลดไม่ได้ (มักเกิดหลังอัปเดตแอปตอนออฟไลน์) → รีโหลดแก้ได้
    const chunkFailed = /dynamically imported module|Loading chunk|Importing a module script failed/i.test(error.message ?? '')
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
        <p className="text-lg font-semibold">หน้านี้มีปัญหา 😵</p>
        <p className="text-sm text-neutral-400">
          {chunkFailed ? 'โหลดหน้านี้ไม่สำเร็จ ลองโหลดใหม่ (ถ้าออฟไลน์อยู่ ต่อเน็ตก่อน)' : 'ข้อมูลในเครื่องไม่หาย กลับหน้าแรกแล้วอัดเสียงต่อได้เลย'}
        </p>
        <p className="max-w-md break-words font-mono text-xs text-neutral-600">{error.message}</p>
        <div className="mt-2 flex gap-2">
          <button
            onClick={() => {
              location.hash = '#/'
              this.setState({ error: null })
            }}
            className="rounded-full bg-red-600 px-4 py-2 text-sm font-medium"
          >
            กลับหน้าแรก
          </button>
          <button onClick={() => location.reload()} className="rounded-full bg-neutral-800 px-4 py-2 text-sm">
            โหลดใหม่
          </button>
        </div>
      </main>
    )
  }
}
