import { analyzeSamples, analyzeVariants } from './analyze.js'

// Web Worker = โปรแกรมเล็กๆ ที่รันแยกจากหน้าจอ คำนวณหนักแค่ไหนปุ่มต่างๆ ก็ยังกดได้ลื่น
// รับ { id, samples, sampleRate, options } หรือ { id, samples, sampleRate, variants } (ห้องทดลอง)
// ส่งกลับ { id, result } หรือ { id, error }
self.onmessage = (event) => {
  const { id, samples, sampleRate, options, variants } = event.data
  try {
    const result = variants
      ? analyzeVariants(samples, sampleRate, variants)
      : analyzeSamples(samples, sampleRate, options)
    self.postMessage({ id, result })
  } catch (error) {
    self.postMessage({ id, error: error.message || String(error) })
  }
}
