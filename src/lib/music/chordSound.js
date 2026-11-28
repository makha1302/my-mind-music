import { voicingToMidi } from './guitar.js'
import { midiToFrequency } from './notes.js'
import { playPianoNotes } from './pianoSound.js'

// เสียงกีตาร์จำลองด้วยวิธี Karplus-Strong (SPEC 4.3) ไม่ต้องมีไฟล์เสียงต่อคอร์ด
// หลักการ: ดีดสาย = เสียงซ่าสั้นๆ วิ่งวนในท่อยาว 1 รอบคลื่น ทุกรอบเฉลี่ยกับตัวข้างๆ (เสียงแหลมหายไปเรื่อยๆ)
// ได้เสียงที่เริ่มสดแล้วค่อยๆ นุ่มลงเหมือนสายจริง
// ความยาวท่อ = อัตราสุ่ม ÷ ความถี่ → สายเสียงต่ำท่อยาว สายเสียงสูงท่อสั้น

const SECONDS = 2.8
const STRUM_GAP = 0.028 // กวาดจากสายบนลงล่าง ห่างกันสายละ 28ms

let context = null
const cache = new Map()

// ฟังคอร์ดเป็นเสียงกีตาร์หรือเปียโน (ผู้ใช้เลือก จำไว้ในเครื่อง) ทุกปุ่ม ▶ ใช้ค่านี้
const INSTRUMENT_KEY = 'chordInstrument'
const listeners = new Set()

export function getChordInstrument() {
  try {
    return localStorage.getItem(INSTRUMENT_KEY) === 'piano' ? 'piano' : 'guitar'
  } catch {
    return 'guitar'
  }
}

export function setChordInstrument(instrument) {
  try {
    localStorage.setItem(INSTRUMENT_KEY, instrument)
  } catch {
    // โหมดส่วนตัว: จำไม่ได้ก็ไม่เป็นไร
  }
  listeners.forEach((listener) => listener(instrument))
}

export function onChordInstrumentChange(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

// สร้าง AudioContext ตอนกดฟังครั้งแรก (เบราว์เซอร์ไม่ให้สร้างเสียงก่อนผู้ใช้แตะอะไร)
function getContext() {
  context ??= new (window.AudioContext || window.webkitAudioContext)()
  if (context.state === 'suspended') context.resume()
  return context
}

function pluckBuffer(ctx, midi) {
  const key = `${ctx.sampleRate}:${midi}`
  if (cache.has(key)) return cache.get(key)

  const rate = ctx.sampleRate
  const exact = rate / midiToFrequency(midi)
  const period = Math.floor(exact)
  // ส่วนทศนิยมของความยาวท่อ ใช้ all-pass ชดเชย ไม่งั้นสายเสียงสูงจะเพี้ยน
  const fraction = exact - period
  const allpass = (1 - fraction) / (1 + fraction)
  // สายเสียงต่ำดังนานกว่าสายเสียงสูง
  const decay = 0.996 + Math.min(0.003, (60 - midi) * 0.0001)

  const length = Math.floor(rate * SECONDS)
  const buffer = ctx.createBuffer(1, length, rate)
  const out = buffer.getChannelData(0)
  const line = new Float32Array(period)
  // เสียงซ่าตอนดีด กรองให้นุ่มลงนิดหน่อย (ดีดด้วยนิ้ว ไม่ใช่ปิ๊กแข็งๆ)
  let previousNoise = 0
  for (let i = 0; i < period; i++) {
    const noise = Math.random() * 2 - 1
    line[i] = 0.5 * (noise + previousNoise)
    previousNoise = noise
  }

  let index = 0
  let apIn = 0
  let apOut = 0
  for (let n = 0; n < length; n++) {
    const current = line[index]
    const next = line[(index + 1) % period]
    const averaged = decay * 0.5 * (current + next)
    // all-pass หน่วงเวลาเศษส่วน
    const shifted = allpass * averaged + apIn - allpass * apOut
    apIn = averaged
    apOut = shifted
    line[index] = shifted
    out[n] = current
    index = (index + 1) % period
  }
  cache.set(key, buffer)
  return buffer
}

// เล่นคอร์ด: กวาดทีละสายเร็วๆ เหมือนดีดลง capo = เสียงจริงสูงขึ้นตามช่องที่หนีบ
export function playChord(voicing, { capo = 0, direction = 'down' } = {}) {
  const ctx = getContext()
  let notes = voicingToMidi(voicing, capo)
  if (direction === 'up') notes = [...notes].reverse()
  if (notes.length === 0) return
  if (getChordInstrument() === 'piano') {
    playPianoNotes(ctx, notes)
    return
  }

  const master = ctx.createGain()
  master.gain.value = 0.9 / Math.sqrt(notes.length)
  // ตัดความถี่สูงจัดออกนิดหน่อย ให้เสียงไม่แหลมบาดหู
  const tone = ctx.createBiquadFilter()
  tone.type = 'lowpass'
  tone.frequency.value = 4500
  master.connect(tone).connect(ctx.destination)

  const start = ctx.currentTime + 0.02
  notes.forEach((midi, i) => {
    const source = ctx.createBufferSource()
    source.buffer = pluckBuffer(ctx, midi)
    source.connect(master)
    source.start(start + i * STRUM_GAP)
  })
}

// เล่นโน้ตเดียว (ตอนจิ้มสายในหน้าสร้างคอร์ด จะได้ยินว่าสายนั้นเสียงอะไร)
export function playNote(midi) {
  const ctx = getContext()
  const source = ctx.createBufferSource()
  source.buffer = pluckBuffer(ctx, midi)
  const gain = ctx.createGain()
  gain.gain.value = 0.6
  source.connect(gain).connect(ctx.destination)
  source.start()
}

// เล่นโน้ตเปียโน (ตอนจิ้มคีย์ในแท็บเปียโน)
export function playPianoKeys(midis) {
  playPianoNotes(getContext(), midis)
}
