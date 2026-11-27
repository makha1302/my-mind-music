// เครื่องมือประมวลผลสัญญาณพื้นฐาน (ไม่ใช้ API ของเบราว์เซอร์ เลยเทสใน Node ได้ และรันใน Web Worker ได้)

// ลดอัตราสุ่มตัวอย่าง (เช่น 48000 → 16000) ให้คำนวณเร็วขึ้น
// เสียงฮัมมีข้อมูลสำคัญไม่เกิน ~4kHz อยู่แล้ว 16kHz เก็บได้ถึง 8kHz เหลือเฟือ
// กรองความถี่สูงก่อนด้วยค่าเฉลี่ยเคลื่อนที่ (กันเสียงแหลมพับลงมาเป็นเสียงหลอก) แล้วค่อยสุ่มแบบเส้นตรง
export function resample(input, fromRate, toRate) {
  if (fromRate === toRate) return Float32Array.from(input)
  const ratio = fromRate / toRate
  let source = input
  if (ratio > 1) {
    const width = Math.ceil(ratio)
    source = new Float32Array(input.length)
    let sum = 0
    for (let i = 0; i < input.length; i++) {
      sum += input[i]
      if (i >= width) sum -= input[i - width]
      source[i] = sum / Math.min(i + 1, width)
    }
  }
  const length = Math.floor(source.length / ratio)
  const output = new Float32Array(length)
  for (let i = 0; i < length; i++) {
    const position = i * ratio
    const left = Math.floor(position)
    const right = Math.min(left + 1, source.length - 1)
    const fraction = position - left
    output[i] = source[left] * (1 - fraction) + source[right] * fraction
  }
  return output
}

// รวมหลายช่องเสียง (สเตอริโอ) เป็นช่องเดียว
export function mixToMono(channels) {
  if (channels.length === 1) return Float32Array.from(channels[0])
  const output = new Float32Array(channels[0].length)
  for (const channel of channels) {
    for (let i = 0; i < output.length; i++) output[i] += channel[i] / channels.length
  }
  return output
}

// หน้าต่าง Hann ใช้คูณก่อนแปลงฟูริเยร์ ลดขอบกระตุกของแต่ละช่วง
export function hannWindow(size) {
  const window = new Float32Array(size)
  for (let i = 0; i < size; i++) window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1))
  return window
}

export function rms(input, start, length) {
  let sum = 0
  const end = Math.min(start + length, input.length)
  for (let i = start; i < end; i++) sum += input[i] * input[i]
  return Math.sqrt(sum / Math.max(1, end - start))
}

// ค่าที่ p เปอร์เซ็นต์ของข้อมูลต่ำกว่า (p = 0.5 = มัธยฐาน)
export function percentile(values, p) {
  if (values.length === 0) return 0
  const sorted = Float64Array.from(values).sort()
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]
}

// ค่าเฉลี่ยเคลื่อนที่แบบอยู่ตรงกลาง (ใช้หาเส้นฐานแล้วลบออก)
export function movingAverage(input, width) {
  const half = Math.floor(width / 2)
  const prefix = new Float64Array(input.length + 1)
  for (let i = 0; i < input.length; i++) prefix[i + 1] = prefix[i] + input[i]
  const output = new Float32Array(input.length)
  for (let i = 0; i < input.length; i++) {
    const from = Math.max(0, i - half)
    const to = Math.min(input.length, i + half + 1)
    output[i] = (prefix[to] - prefix[from]) / (to - from)
  }
  return output
}

// สหสัมพันธ์เพียร์สัน: -1 (ตรงข้าม) ถึง 1 (รูปร่างเหมือนกัน)
export function pearson(a, b) {
  const n = a.length
  let meanA = 0
  let meanB = 0
  for (let i = 0; i < n; i++) {
    meanA += a[i] / n
    meanB += b[i] / n
  }
  let top = 0
  let sumA = 0
  let sumB = 0
  for (let i = 0; i < n; i++) {
    const da = a[i] - meanA
    const db = b[i] - meanB
    top += da * db
    sumA += da * da
    sumB += db * db
  }
  return sumA === 0 || sumB === 0 ? 0 : top / Math.sqrt(sumA * sumB)
}
