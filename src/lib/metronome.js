// เมโทรนอม: เสียงคลิกตามจังหวะ (จังหวะแรกของห้องเสียงสูงกว่า)
// ใช้วิธี "ตั้งเวลาล่วงหน้า" ของ Web Audio: ทุก 25ms ดูว่าภายใน 0.1 วินาทีข้างหน้ามีคลิกไหนต้องดัง แล้วจองเวลาไว้กับนาฬิกาเสียง
// แม่นกว่าใช้ setTimeout ยิงเสียงตรงๆ (setTimeout คลาดได้หลายสิบ ms เวลาเครื่องยุ่ง)

const LOOKAHEAD_MS = 25
const SCHEDULE_AHEAD = 0.1

export function createMetronome() {
  let context = null
  let timer = null
  let nextTime = 0
  let beat = 0
  let bpm = 100
  let beatsPerBar = 4
  let onBeat = null

  function click(time, accent) {
    const osc = context.createOscillator()
    const gain = context.createGain()
    osc.frequency.value = accent ? 1600 : 1000
    gain.gain.setValueAtTime(0.0001, time)
    gain.gain.exponentialRampToValueAtTime(accent ? 0.9 : 0.5, time + 0.002)
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.05)
    osc.connect(gain).connect(context.destination)
    osc.start(time)
    osc.stop(time + 0.06)
  }

  function schedule() {
    while (nextTime < context.currentTime + SCHEDULE_AHEAD) {
      const accent = beat % beatsPerBar === 0
      click(nextTime, accent)
      // บอกหน้าจอให้ไฟกะพริบตรงเวลาเสียง
      const current = beat % beatsPerBar
      const delay = Math.max(0, (nextTime - context.currentTime) * 1000)
      setTimeout(() => onBeat?.(current), delay)
      nextTime += 60 / bpm
      beat++
    }
  }

  return {
    start(options = {}) {
      bpm = options.bpm ?? bpm
      beatsPerBar = options.beatsPerBar ?? beatsPerBar
      onBeat = options.onBeat ?? onBeat
      context ??= new (window.AudioContext || window.webkitAudioContext)()
      context.resume?.()
      this.stop()
      beat = 0
      nextTime = context.currentTime + 0.05
      schedule()
      timer = setInterval(schedule, LOOKAHEAD_MS)
    },
    stop() {
      clearInterval(timer)
      timer = null
    },
    setBpm(value) {
      bpm = value
    },
    get running() {
      return timer !== null
    },
    close() {
      this.stop()
      context?.close().catch(() => {})
      context = null
    },
  }
}
