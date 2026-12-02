// คัดลอกข้อความที่ต้องรอเตรียมก่อน (เช่น อ่านเพลงจากฐานข้อมูล)
// Safari บนไอโฟน/ไอแพดยอมให้คัดลอกเฉพาะตอนที่ยังอยู่ในจังหวะกดปุ่ม ถ้ารอ (await) ก่อนแล้วค่อย writeText
// จะโดนปฏิเสธ → ส่ง "สัญญาว่าจะมีข้อความ" ให้ ClipboardItem ทันทีที่กด แล้วค่อยเตรียมข้อความตามหลัง
// เบราว์เซอร์ที่ไม่มี ClipboardItem → รอข้อความแล้ว writeText แบบเดิม
export async function copyText(textPromise) {
  const text = Promise.resolve(textPromise)
  if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    try {
      const blob = text.then((value) => new Blob([value], { type: 'text/plain' }))
      await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })])
      return
    } catch {
      // บางเบราว์เซอร์รับ ClipboardItem แต่ไม่รับแบบรอข้อความ → ลองแบบเดิม
    }
  }
  await navigator.clipboard.writeText(await text)
}
