import { chordNamesForVoicing, STANDARD_CHORDS } from './chords.js'
import { chordPitchClasses, formatChordName } from './chordNames.js'
import { TUNING } from './guitar.js'
import { mod12, parseNoteName } from './notes.js'
import { findVoicings } from './voicingSearch.js'

// หาท่าจับจากชื่อคอร์ด (เช่นพิมพ์ "Bm7") ให้ได้ครบทุกตัวโน้ต
// ใช้ "ท่าเลื่อนได้" (movable shapes) แบบที่มือกีตาร์ใช้กัน: ท่าเดียวกันเลื่อนขึ้นลงคอกีตาร์ = เปลี่ยนตัวโน้ต
// - รูป E: รากอยู่สาย 6 (E ต่ำ)   - รูป A: รากอยู่สาย 5
// r = ช่องของราก ตัวเลขอื่นคือห่างจาก r กี่ช่อง (-1 = ไม่ดีด)
// ทุกท่าที่สร้างจะถูกตรวจซ้ำด้วยตัวหาชื่อคอร์ด ท่าไหนชื่อไม่ตรงจะไม่ถูกเสนอ (กันพิมพ์สูตรผิด)

const X = null
export const MOVABLE_SHAPES = {
  E: {
    rootString: 0,
    forms: {
      '': [0, 2, 2, 1, 0, 0],
      m: [0, 2, 2, 0, 0, 0],
      '7': [0, 2, 0, 1, 0, 0],
      m7: [0, 2, 0, 0, 0, 0],
      maj7: [0, X, 1, 1, 0, X],
      sus4: [0, 2, 2, 2, 0, 0],
      '7sus4': [0, 2, 0, 2, 0, 0],
      '5': [0, 2, 2, X, X, X],
      '6': [0, X, -1, 1, 0, X],
      m6: [0, X, -1, 0, 0, X],
      '9': [0, X, 0, 1, 0, 2],
      m7b5: [0, X, 0, 0, -1, X],
      dim7: [0, X, -1, 0, -1, X],
    },
  },
  A: {
    rootString: 1,
    forms: {
      '': [X, 0, 2, 2, 2, 0],
      m: [X, 0, 2, 2, 1, 0],
      '7': [X, 0, 2, 0, 2, 0],
      m7: [X, 0, 2, 0, 1, 0],
      maj7: [X, 0, 2, 1, 2, 0],
      sus2: [X, 0, 2, 2, 0, 0],
      sus4: [X, 0, 2, 2, 3, 0],
      '7sus4': [X, 0, 2, 0, 3, 0],
      '5': [X, 0, 2, 2, X, X],
      '6': [X, 0, 2, 2, 2, 2],
      '9': [X, 0, -1, 0, 0, X],
      m9: [X, 0, -2, 0, 0, X],
      add9: [X, 0, 2, 4, 2, 0],
      m7b5: [X, 0, 1, 0, 1, X],
      dim7: [X, 0, 1, -1, 1, X],
      aug: [X, 0, 3, 2, 2, X],
    },
  },
}

// "Bm7" / "f#m" / "Bb" / "C#m7b5" → { root, suffix } หรือ null
export function parseChordName(text) {
  const match = text.trim().match(/^([A-Ga-g])([#b]?)(.*)$/)
  if (!match) return null
  const root = parseNoteName(match[1].toUpperCase() + match[2])
  if (root == null) return null
  const suffix = match[3].trim().replace(/^min(?!or)/i, 'm').replace(/^M7/, 'maj7').replace(/^maj$/i, '')
  return { root, suffix }
}

const MAX_FRET = 15

// ท่าจับทั้งหมดของชื่อคอร์ดนี้: ท่าเปิดจากคอร์ดมาตรฐานก่อน แล้วตามด้วยท่าทาบรูป E / รูป A ที่ช่องต่ำๆ ก่อน
// มีท่าน้อยกว่านี้ → ให้ตัวค้นหาท่า (voicingSearch.js) หาท่าที่จับได้จริงมาเสริม
const MIN_RESULTS = 3

export function voicingsForChordName(text) {
  // "Am/D" → ส่วนคอร์ด "Am" + เบส "D"
  const [head, bassText] = text.trim().split('/')
  const parsed = parseChordName(head ?? '')
  if (!parsed) return []
  let bass = parsed.root
  if (bassText !== undefined) {
    bass = parseNoteName(bassText.trim().charAt(0).toUpperCase() + bassText.trim().slice(1))
    if (bass == null) return []
  }
  const name = formatChordName({ root: parsed.root, suffix: parsed.suffix, bass })
  const slash = bass !== parsed.root
  const results = []
  const seen = new Set()
  const add = (voicing, label) => {
    const key = voicing.join(',')
    if (seen.has(key)) return
    // ตรวจซ้ำว่าตัวหาชื่อเรียกท่านี้ด้วยชื่อที่ต้องการจริง
    if (!chordNamesForVoicing(voicing).some((n) => n.name === name)) return
    seen.add(key)
    results.push({ name, voicing, label })
  }

  for (const chord of STANDARD_CHORDS) {
    if (chord.name === name) add(chord.voicing, 'ท่าเปิด')
  }
  for (const [shapeName, shape] of Object.entries(MOVABLE_SHAPES)) {
    const form = shape.forms[parsed.suffix]
    if (!form || slash) continue
    const base = mod12(parsed.root - TUNING[shape.rootString])
    for (const rootFret of [base, base + 12]) {
      const voicing = form.map((offset) => (offset === null ? -1 : rootFret + offset))
      const pressed = voicing.filter((fret) => fret >= 0)
      if (pressed.some((fret) => fret > MAX_FRET) || voicing.some((fret, i) => form[i] !== null && fret < 0)) continue
      add(voicing, rootFret === 0 ? `ท่าเปิดรูป ${shapeName}` : `รูป ${shapeName} ช่อง ${rootFret}`)
    }
  }
  // คอร์ดที่ไม่มีท่าสำเร็จรูป (เช่น Cadd9, Dm9, Am/D) หรือมีน้อย → ค้นหาท่าที่จับได้จริงจากโน้ตของคอร์ด
  if (results.length < MIN_RESULTS) {
    const target = chordPitchClasses(name)
    if (target) {
      for (const voicing of findVoicings(target.tones, target.bass ?? target.root, { limit: 6 })) {
        add(voicing, 'ท่าที่หาให้')
      }
    }
  }
  return results.sort((a, b) => lowestFret(a.voicing) - lowestFret(b.voicing))
}

const lowestFret = (voicing) => Math.min(...voicing.filter((fret) => fret > 0), 99)

// ชื่อท้ายคอร์ดที่หาท่าให้ได้ (ไว้โชว์เป็นตัวอย่างในช่องค้นหา)
export const SEARCHABLE_SUFFIXES = [...new Set(Object.values(MOVABLE_SHAPES).flatMap((shape) => Object.keys(shape.forms)))]
