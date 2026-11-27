// สร้าง "เสียงฮัมปลอม" ไว้เทสตัววิเคราะห์ โดยรู้คำตอบที่ถูกอยู่แล้ว (คีย์ + BPM)
// ใกล้เคียงเสียงคนพอสมควร: มีฮาร์โมนิก, สั่นเสียง (vibrato), ไถเสียงระหว่างโน้ต, หายใจเว้นช่วง, เสียงซ่าพื้นหลัง
// แต่ของจริงยากกว่านี้ → ผลจริงต้องดูจากห้องทดลอง #/lab กับคลิปของมาฆะ

// สุ่มแบบกำหนดเมล็ดได้ รันกี่ครั้งก็ได้เสียงเดิม เทสจะได้ไม่ผ่านบ้างไม่ผ่านบ้าง
export function seededRandom(seed) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

const MAJOR = [0, 2, 4, 5, 7, 9, 11]
const MINOR = [0, 2, 3, 5, 7, 8, 10]

// ทำนองสุ่มในคีย์ที่กำหนด เน้นโน้ตหลัก (1, 3, 5) และจบที่โน้ตหลัก แบบที่ทำนองจริงมักเป็น
export function makeMelody({ tonicMidi, mode, bars = 8, random }) {
  const scale = mode === 'minor' ? MINOR : MAJOR
  const degreeWeights = [5, 1.5, 3, 1.5, 4, 1.5, 1]
  const durations = [0.5, 0.5, 0.5, 1, 1, 1.5, 2]
  const notes = []
  let beats = 0
  let degree = 0
  while (beats < bars * 4 - 2) {
    // ก้าวไปโน้ตใกล้ๆ บ่อยกว่ากระโดดไกล
    const options = [-2, -1, 1, 2, 0, 4, -3].map((step) => degree + step)
    const weights = options.map((d) => degreeWeights[((d % 7) + 7) % 7] * (Math.abs(d - degree) <= 2 ? 2 : 1))
    let pick = random() * weights.reduce((a, b) => a + b, 0)
    let next = options[0]
    for (let i = 0; i < options.length; i++) {
      pick -= weights[i]
      if (pick <= 0) {
        next = options[i]
        break
      }
    }
    degree = Math.max(-3, Math.min(9, next))
    const octave = Math.floor(degree / 7)
    const midi = tonicMidi + 12 * octave + scale[((degree % 7) + 7) % 7]
    const beatsLong = durations[Math.floor(random() * durations.length)]
    // บางทีเว้นหายใจ
    const rest = random() < 0.12 ? 0.5 : 0
    notes.push({ midi, startBeat: beats, beats: beatsLong })
    beats += beatsLong + rest
  }
  notes.push({ midi: tonicMidi, startBeat: beats, beats: 2 })
  return notes
}

export function renderHum(notes, { bpm, sampleRate = 44100, detuneCents = 0, random, noise = 0.004 }) {
  const secondsPerBeat = 60 / bpm
  const last = notes[notes.length - 1]
  const totalSeconds = (last.startBeat + last.beats) * secondsPerBeat + 0.5
  const out = new Float32Array(Math.ceil(totalSeconds * sampleRate))
  const harmonics = [1, 0.55, 0.3, 0.18, 0.1]
  let phase = 0

  for (let n = 0; n < notes.length; n++) {
    const note = notes[n]
    // คนร้องไม่ตรงจังหวะเป๊ะ เลื่อนนิดหน่อย ±20ms
    const start = Math.floor((note.startBeat * secondsPerBeat + (random() - 0.5) * 0.04) * sampleRate)
    const length = Math.floor(note.beats * secondsPerBeat * 0.92 * sampleRate)
    const previousMidi = n > 0 ? notes[n - 1].midi : note.midi
    const glide = Math.floor(0.04 * sampleRate)
    for (let i = 0; i < length; i++) {
      const t = i / sampleRate
      const midiNow = (i < glide ? previousMidi + (note.midi - previousMidi) * (i / glide) : note.midi) + detuneCents / 100
      const vibrato = 0.2 * Math.sin(2 * Math.PI * 5.2 * t) * Math.min(1, t / 0.3)
      const hz = 440 * 2 ** ((midiNow + vibrato - 69) / 12)
      phase += (2 * Math.PI * hz) / sampleRate
      const attack = Math.min(1, t / 0.03)
      const release = Math.min(1, (length - i) / (0.05 * sampleRate))
      let sample = 0
      for (let h = 0; h < harmonics.length; h++) sample += harmonics[h] * Math.sin((h + 1) * phase)
      const index = start + i
      if (index >= 0 && index < out.length) out[index] += 0.25 * sample * attack * release
    }
  }
  for (let i = 0; i < out.length; i++) out[i] += noise * (random() * 2 - 1)
  return out
}
