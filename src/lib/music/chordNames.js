import { mod12, noteName, parseNoteName } from './notes.js'

// หาชื่อคอร์ดทั้งหมดที่เป็นไปได้จากชุดโน้ต (SPEC 4.3)
// ท่าเดียวมีได้หลายชื่อ เช่น D–A–C–E–A = D7sus2 / Dm9(no3) / Am/D ผู้ใช้เลือกเองว่าจะเรียกว่าอะไร
//
// วิธีคิด: ลองให้โน้ตแต่ละตัวเป็น "ราก" (root) ทีละตัว แล้วดูว่าโน้ตที่เหลือห่างจากรากกี่ครึ่งเสียง
// แล้วเทียบกับสูตรคอร์ด เช่น m7 = ราก + 3 + 7 + 10 ครึ่งเสียง
// ถ้าโน้ตต่ำสุด (เบส) ไม่ใช่ราก = คอร์ดกลับ เขียนเป็น "ชื่อ/เบส" เช่น C/E
// ถ้าเบสไม่อยู่ในคอร์ดเลย = เบสแยก เช่น Am/D (ท่า Am แต่มี D อยู่ล่างสุด)

// ระยะห่างจากราก (ครึ่งเสียง): 0 ราก, 2 = 9, 3 = ไมเนอร์ 3, 4 = เมเจอร์ 3, 5 = 4/11, 6 = b5, 7 = 5, 8 = #5, 9 = 6/13, 10 = b7, 11 = maj7
// tones = โน้ตทั้งหมดของสูตร, omit = โน้ตที่ละได้โดยยังเรียกชื่อนี้ (ปกติคือคู่ 5 ซึ่งมือกีตาร์ตัดบ่อย)
// cost = ความซับซ้อนของชื่อ (ยิ่งน้อยยิ่งขึ้นก่อน)
const FORMULAS = [
  { suffix: '', tones: [0, 4, 7], cost: 0 },
  { suffix: 'm', tones: [0, 3, 7], cost: 0 },
  { suffix: '5', tones: [0, 7], cost: 0.5 },
  { suffix: 'sus2', tones: [0, 2, 7], cost: 1 },
  { suffix: 'sus4', tones: [0, 5, 7], cost: 1 },
  { suffix: 'dim', tones: [0, 3, 6], cost: 1.5 },
  { suffix: 'aug', tones: [0, 4, 8], cost: 1.5 },
  { suffix: '7', tones: [0, 4, 7, 10], omit: [7], cost: 1 },
  { suffix: 'maj7', tones: [0, 4, 7, 11], omit: [7], cost: 1 },
  { suffix: 'm7', tones: [0, 3, 7, 10], omit: [7], cost: 1 },
  // คอร์ด 6 ที่ไม่มีคู่ 5 = ทรัยแอดกลับ (F–A–D = Dm/F) คนเรียกแบบนั้นมากกว่า เลยหักคะแนนการละ 5 หนักขึ้น
  { suffix: '6', tones: [0, 4, 7, 9], omit: [7], omitCost: 1.5, cost: 1.2 },
  { suffix: 'm6', tones: [0, 3, 7, 9], omit: [7], omitCost: 1.5, cost: 1.2 },
  { suffix: 'm7b5', tones: [0, 3, 6, 10], cost: 1.5 },
  { suffix: 'dim7', tones: [0, 3, 6, 9], cost: 1.5 },
  { suffix: 'm(maj7)', tones: [0, 3, 7, 11], omit: [7], cost: 2 },
  { suffix: '7sus4', tones: [0, 5, 7, 10], omit: [7], cost: 1.5 },
  { suffix: '7sus2', tones: [0, 2, 7, 10], omit: [7], cost: 1.5 },
  { suffix: 'add9', tones: [0, 4, 7, 2], omit: [7], cost: 1.5 },
  { suffix: 'm(add9)', tones: [0, 3, 7, 2], omit: [7], cost: 1.5 },
  { suffix: 'add11', tones: [0, 4, 7, 5], omit: [7], cost: 2 },
  { suffix: 'm(add11)', tones: [0, 3, 7, 5], omit: [7], cost: 2 },
  { suffix: '6/9', tones: [0, 4, 7, 9, 2], omit: [7], cost: 2 },
  { suffix: 'm6/9', tones: [0, 3, 7, 9, 2], omit: [7], cost: 2 },
  { suffix: 'm9', tones: [0, 3, 7, 10, 2], omit: [7], cost: 2 },
  { suffix: '9', tones: [0, 4, 7, 10, 2], omit: [7], cost: 2 },
  { suffix: 'maj9', tones: [0, 4, 7, 11, 2], omit: [7], cost: 2 },
  { suffix: '9sus4', tones: [0, 5, 7, 10, 2], omit: [7], cost: 2.5 },
  { suffix: 'm11', tones: [0, 3, 7, 10, 2, 5], omit: [7, 2], cost: 2.5 },
  { suffix: '11', tones: [0, 4, 7, 10, 2, 5], omit: [7, 2], cost: 3 },
  { suffix: 'm13', tones: [0, 3, 7, 10, 2, 9], omit: [7, 2], cost: 3 },
  { suffix: '13', tones: [0, 4, 7, 10, 2, 9], omit: [7, 2], cost: 3 },
  { suffix: 'maj13', tones: [0, 4, 7, 11, 2, 9], omit: [7, 2], cost: 3 },
  { suffix: 'maj7#11', tones: [0, 4, 7, 11, 6], omit: [7], cost: 3 },
  { suffix: '7b9', tones: [0, 4, 7, 10, 1], omit: [7], cost: 3 },
  { suffix: '7#9', tones: [0, 4, 7, 10, 3], omit: [7], cost: 3 },
  { suffix: '7b5', tones: [0, 4, 6, 10], cost: 3 },
  { suffix: '7#5', tones: [0, 4, 8, 10], cost: 3 },
]

const THIRDS = [3, 4]

// ค่าปรับคะแนน (ยิ่งมากยิ่งไปอยู่ท้ายรายการ)
const PENALTY = {
  inversion: 2.5, // เบสเป็นโน้ตในคอร์ดแต่ไม่ใช่ราก เช่น C/E
  foreignBass: 3.5, // เบสไม่อยู่ในคอร์ด เช่น Am/D
  noThird: 2.5, // ไม่มีคู่ 3 เลยต้องเขียน (no3)
  noFifthTriad: 3, // ทรัยแอดที่ไม่มีคู่ 5 เขียน (no5)
  omitted: 0.3, // ละโน้ตที่ละได้ (นิดหน่อย ให้ท่าที่ครบขึ้นก่อน)
}

const setOf = (values) => new Set(values)
const isSubset = (a, b) => [...a].every((v) => b.has(v))

// ชุดโน้ต (เทียบจากราก) ตรงกับสูตรนี้ไหม คืน { extraCost, label } หรือ null
function matchFormula(rel, formula) {
  const tones = setOf(formula.tones)
  if (!isSubset(rel, tones)) return null
  const omittable = setOf(formula.omit ?? [])
  const missing = formula.tones.filter((t) => !rel.has(t))
  if (missing.length === 0) return { extraCost: 0, label: '' }
  if (missing.every((t) => omittable.has(t))) {
    return { extraCost: (formula.omitCost ?? PENALTY.omitted) * missing.length, label: '' }
  }

  // ขาดคู่ 3 (และอาจขาดโน้ตที่ละได้) → เรียกชื่อเดิมแล้วต่อท้าย (no3)
  const third = formula.tones.find((t) => THIRDS.includes(t))
  if (third != null && missing.includes(third) && missing.every((t) => t === third || omittable.has(t))) {
    // ทรัยแอดเหลือแค่ราก+5 เรียก "5" อยู่แล้ว ไม่ต้องมี C(no3)
    if (formula.tones.length === 3) return null
    return { extraCost: PENALTY.noThird + PENALTY.omitted * (missing.length - 1), label: '(no3)' }
  }
  // ทรัยแอดขาดคู่ 5 เช่น C-E → C(no5)
  if (formula.tones.length === 3 && missing.length === 1 && missing[0] === 7) {
    return { extraCost: PENALTY.noFifthTriad, label: '(no5)' }
  }
  return null
}

// pitchClasses = โน้ตที่ดัง (0–11 ซ้ำได้), bass = pitch class ของโน้ตต่ำสุด
// คืนรายการ { root, suffix, bass, name, cost } เรียงจากชื่อที่น่าจะเรียกมากที่สุด
export function nameChord(pitchClasses, bass) {
  const pcs = setOf(pitchClasses.map(mod12))
  if (pcs.size === 0) return []
  if (pcs.size === 1) {
    const only = [...pcs][0]
    return [{ root: only, suffix: '', bass: only, name: `${noteName(only)} (โน้ตเดียว)`, cost: 0, single: true }]
  }

  // ชุดโน้ตนี้เป็นคอร์ดเต็มๆ ได้ด้วยรากใดรากหนึ่งไหม (เช่น C–E–G = C) ใช้กันชื่อเบสแยกที่บางเกินไป
  const anyFullMatch = [...pcs].some((root) => {
    const rel = setOf([...pcs].map((pc) => mod12(pc - root)))
    return FORMULAS.some((formula) => matchFormula(rel, formula))
  })

  const results = []
  for (const root of pcs) {
    const candidates = [{ tones: pcs, foreign: false }]
    // ลองแบบ "เบสแยก": ตัดเบสออกแล้วดูว่าที่เหลือเป็นคอร์ดอะไร
    // แต่ถ้าที่เหลือแค่ 2 โน้ต (เช่น C–G) ทั้งที่รวมเบสแล้วเป็นคอร์ดเต็มอยู่แล้ว (C–E–G) ไม่ต้องเรียก C5/E ให้งง
    if (bass !== root) {
      const withoutBass = setOf([...pcs].filter((pc) => pc !== bass))
      const tooThin = withoutBass.size <= 2 && anyFullMatch
      if (withoutBass.has(root) && withoutBass.size >= 2 && !tooThin) candidates.push({ tones: withoutBass, foreign: true })
    }
    for (const { tones, foreign } of candidates) {
      const rel = setOf([...tones].map((pc) => mod12(pc - root)))
      FORMULAS.forEach((formula, order) => {
        const match = matchFormula(rel, formula)
        if (!match) return
        let cost = formula.cost + match.extraCost
        if (bass !== root) cost += foreign ? PENALTY.foreignBass : PENALTY.inversion
        const suffix = formula.suffix + match.label
        results.push({ root, suffix, bass, cost, order, foreign })
      })
    }
  }

  // ชื่อซ้ำกัน (รากเดียวกัน + ชื่อเดียวกัน) เก็บอันที่คะแนนดีสุด
  // และชุดโน้ตเดียวกันที่ได้ทั้ง "9(no3)" และ "m9(no3)" (โน้ตเหมือนกันเป๊ะ) เก็บไว้อันเดียว
  const best = new Map()
  for (const r of results) {
    const key = r.suffix.endsWith('(no3)')
      ? `${r.root}|${r.suffix.replace(/^m(?!aj)/, '')}|${r.foreign}`
      : `${r.root}|${r.suffix}|${r.foreign}`
    const current = best.get(key)
    if (!current || r.cost < current.cost || (r.cost === current.cost && preferMinorNo3(r, current))) best.set(key, r)
  }

  // ชื่อที่เขียนออกมาเหมือนกัน (เช่น C6/G แบบกลับคอร์ด กับแบบเบสแยก) เหลืออันเดียว
  const seen = new Set()
  return [...best.values()]
    .sort((a, b) => a.cost - b.cost || a.order - b.order)
    .map((r) => ({ root: r.root, suffix: r.suffix, bass: r.bass, cost: r.cost, name: formatChordName(r) }))
    .filter((r) => !seen.has(r.name) && seen.add(r.name))
}

// ชุดโน้ตแบบ (no3) เรียกได้ทั้ง m9(no3) และ 9(no3) ใช้แบบไมเนอร์ตามตัวอย่างใน SPEC (Dm9(no3))
function preferMinorNo3(a, b) {
  return a.suffix.startsWith('m') && !a.suffix.startsWith('maj') && !(b.suffix.startsWith('m') && !b.suffix.startsWith('maj'))
}

// ชื่อรากแบบที่มือกีตาร์เรียกจริง: ส่วนใหญ่ตาม NOTE_NAMES (Eb, Ab, Bb)
// ยกเว้นคอร์ดไมเนอร์บนโน้ต 8 เรียก G#m ไม่ใช่ Abm (เหมือนในคีย์ E major)
function rootName(root, suffix) {
  const minorish = (suffix.startsWith('m') && !suffix.startsWith('maj')) || suffix.startsWith('dim')
  if (mod12(root) === 8 && minorish) return 'G#'
  return noteName(root)
}

export function formatChordName({ root, suffix, bass }) {
  const base = `${rootName(root, suffix)}${suffix}`
  return bass == null || bass === root ? base : `${base}/${noteName(bass)}`
}

// เลื่อนชื่อคอร์ดขึ้น/ลง (ใช้ตอนมี capo: ท่า Am + capo 2 = เสียงจริง Bm)
// รับชื่อแบบข้อความ เพราะชื่อที่ผู้ใช้เลือกเก็บเป็นข้อความ
export function transposeChordName(name, semitones) {
  if (!semitones) return name
  const match = name.match(/^([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?$/)
  if (!match) return name
  const [, rootText, suffix, bassText] = match
  const root = parseNoteName(rootText)
  if (root == null) return name
  const bass = bassText ? parseNoteName(bassText) : null
  return formatChordName({
    root: mod12(root + semitones),
    suffix,
    bass: bass == null ? null : mod12(bass + semitones),
  })
}

// ชื่อคอร์ด → โน้ตที่ต้องมี (pitch class) + โน้ตเบส ใช้หาท่าจับจากชื่อ
// "Cadd9" → { tones: {0,4,7,2}, bass: null }, "Am/D" → { tones: {9,0,4,2}, bass: 2 }
// (no3)/(no5) = ตัดคู่ 3/คู่ 5 ออก, ชนิดที่ไม่รู้จัก = null
export function chordPitchClasses(name) {
  const match = name.trim().match(/^([A-Ga-g][#b]?)(.*?)(?:\/([A-Ga-g][#b]?))?$/)
  if (!match) return null
  const root = parseNoteName(match[1].charAt(0).toUpperCase() + match[1].slice(1))
  if (root == null) return null
  let suffix = match[2]
  const omit = []
  if (suffix.endsWith('(no3)')) {
    suffix = suffix.slice(0, -5)
    omit.push(3, 4)
  } else if (suffix.endsWith('(no5)')) {
    suffix = suffix.slice(0, -5)
    omit.push(7)
  }
  const formula = FORMULAS.find((f) => f.suffix === suffix)
  if (!formula) return null
  const tones = new Set(formula.tones.filter((t) => !omit.includes(t)).map((t) => mod12(root + t)))
  const bass = match[3] ? parseNoteName(match[3].charAt(0).toUpperCase() + match[3].slice(1)) : null
  if (bass != null) tones.add(bass)
  return { root, tones, bass }
}
