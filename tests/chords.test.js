import assert from 'node:assert/strict'
import { test } from 'node:test'
import { transposeChordName } from '../src/lib/music/chordNames.js'
import { chordDisplayName, chordNamesForVoicing, STANDARD_CHORDS } from '../src/lib/music/chords.js'
import { formatChordName, nameChord } from '../src/lib/music/chordNames.js'
import { MOVABLE_SHAPES, parseChordName, voicingsForChordName } from '../src/lib/music/chordShapes.js'
import { diagramWindow, formatVoicing, parseVoicing, TUNING } from '../src/lib/music/guitar.js'
import { mod12, NOTE_NAMES } from '../src/lib/music/notes.js'

const names = (voicingText) => chordNamesForVoicing(parseVoicing(voicingText)).map((c) => c.name)

// เกณฑ์ "เสร็จ" ของขั้นที่ 3 ใน SPEC ข้อ 8
test('SPEC: X-5-7-5-6-5 ได้ Dm7', () => {
  assert.equal(names('X-5-7-5-6-5')[0], 'Dm7')
})

test('SPEC: X-5-7-5-5-5 ได้ D7sus2 และมี Am/D กับ Dm9(no3) ในรายชื่อ', () => {
  const list = names('X-5-7-5-5-5')
  console.log('  X-5-7-5-5-5 →', list.join(', '))
  assert.equal(list[0], 'D7sus2')
  assert.ok(list.includes('Am/D'))
  assert.ok(list.includes('Dm9(no3)'))
})

test('คอร์ดมาตรฐานทุกตัว ตัวหาชื่อเรียกได้ชื่อเดียวกับที่ตั้งไว้เป็นอันดับ 1', () => {
  const wrong = []
  for (const chord of STANDARD_CHORDS) {
    const found = chordNamesForVoicing(chord.voicing)[0]?.name
    if (found !== chord.name) wrong.push(`${chord.name} (${formatVoicing(chord.voicing)}) → ${found}`)
  }
  assert.deepEqual(wrong, [])
})

test('คอร์ดกลับ: C/E', () => {
  assert.equal(names('0-3-2-0-1-0')[0], 'C/E')
})

test('ท่า Am + capo 2 = เสียงจริง Bm (SPEC 4.3)', () => {
  const am = parseVoicing('X-0-2-2-1-0')
  assert.deepEqual(chordDisplayName({ voicing: am }, 2), { shape: 'Am', sounding: 'Bm' })
  assert.equal(transposeChordName('Am/D', 2), 'Bm/E')
  assert.equal(transposeChordName('F#m7', 1), 'Gm7')
  assert.equal(transposeChordName('Bb', 2), 'C')
})

test('ชื่อที่ผู้ใช้เลือกเองชนะชื่ออันดับ 1', () => {
  const voicing = parseVoicing('X-5-7-5-5-5')
  assert.equal(chordDisplayName({ voicing, chosenName: 'Am/D' }).shape, 'Am/D')
})

test('ท่าแปลกๆ ไม่พัง: ไม่ดีดเลย / โน้ตเดียว / power chord', () => {
  assert.deepEqual(names('X-X-X-X-X-X'), [])
  assert.match(names('X-X-X-X-X-0')[0], /^E/)
  assert.equal(names('3-5-5-X-X-X')[0], 'G5')
})

test('อ่าน/เขียนท่าจับเป็นข้อความ', () => {
  assert.deepEqual(parseVoicing('x 5 7 5 6 5'), [-1, 5, 7, 5, 6, 5])
  assert.equal(parseVoicing('1-2-3'), null)
  assert.equal(formatVoicing([-1, 0, 2, 2, 1, 0]), 'X-0-2-2-1-0')
})

test('ช่วงที่โชว์ในรูปท่าจับ', () => {
  assert.deepEqual(diagramWindow([-1, 0, 2, 2, 1, 0]), { startFret: 1, frets: 5 })
  assert.deepEqual(diagramWindow([-1, 5, 7, 5, 6, 5]), { startFret: 5, frets: 5 })
})

test('อ่านชื่อคอร์ดที่พิมพ์มา', () => {
  assert.deepEqual(parseChordName('Bm7'), { root: 11, suffix: 'm7' })
  assert.deepEqual(parseChordName('f#m'), { root: 6, suffix: 'm' })
  assert.deepEqual(parseChordName('Bbmaj7'), { root: 10, suffix: 'maj7' })
  assert.deepEqual(parseChordName('CM7'), { root: 0, suffix: 'maj7' })
  assert.equal(parseChordName('H7'), null)
})

test('หาท่าจากชื่อได้ทุกตัวโน้ต และทุกท่าเรียกชื่อตรง', () => {
  const missing = []
  for (const suffix of ['', 'm', '7', 'm7', 'maj7', 'sus4', '5']) {
    for (const note of NOTE_NAMES) {
      const found = voicingsForChordName(note + suffix)
      if (found.length === 0) missing.push(note + suffix)
    }
  }
  assert.deepEqual(missing, [])
})

test('ทุกสูตรท่าทาบ (ทุกรูป ทุกชนิด) ตัวหาชื่อเรียกชื่อตรงกับที่ตั้งใจ (กันพิมพ์สูตรผิด)', () => {
  const broken = []
  for (const [shapeName, shape] of Object.entries(MOVABLE_SHAPES)) {
    for (const [suffix, form] of Object.entries(shape.forms)) {
      // วางรากที่ช่อง 5 (กลางคอ ไม่ติดหัวกีตาร์)
      const voicing = form.map((offset) => (offset === null ? -1 : 5 + offset))
      const root = mod12(TUNING[shape.rootString] + 5)
      const want = formatChordName({ root, suffix })
      const names = chordNamesForVoicing(voicing).map((n) => n.name)
      if (!names.includes(want)) broken.push(`รูป ${shapeName} ${suffix || 'major'} → ${names[0]}`)
    }
  }
  assert.deepEqual(broken, [])
})

test('ตัวอย่างจริง: Bm7 มีท่าทาบรูป A ช่อง 2, F มีท่าทาบรูป E ช่อง 1', () => {
  assert.ok(voicingsForChordName('Bm7').some((v) => v.voicing.join() === [-1, 2, 4, 2, 3, 2].join()))
  assert.ok(voicingsForChordName('F').some((v) => v.voicing.join() === [1, 3, 3, 2, 1, 1].join()))
  assert.equal(voicingsForChordName('Am')[0].label, 'ท่าเปิด')
})

test('เปลี่ยนคีย์เพลง: ใช้ท่าสำเร็จรูปถ้ามี ไม่งั้นเลื่อนทั้งท่า ชื่อถูกเสมอ', async () => {
  const { transposeChord, transposeKey, capoForTranspose } = await import('../src/lib/music/transpose.js')
  // G +2 → A (ท่าเปิด)
  assert.deepEqual(transposeChord({ voicing: parseVoicing('3-2-0-0-0-3'), chosenName: 'G' }, 2), { voicing: parseVoicing('X-0-2-2-2-0'), chosenName: 'A' })
  // Am +2 → Bm
  assert.equal(transposeChord({ voicing: parseVoicing('X-0-2-2-1-0') }, 2).chosenName, 'Bm')
  // ท่าสร้างเอง Am/D +2 → Bm/E (ได้ท่าที่หาให้ซึ่งจับง่ายกว่าการเลื่อนทั้งท่า แต่ชื่อต้องถูก)
  const custom = transposeChord({ voicing: parseVoicing('X-5-7-5-5-5'), chosenName: 'Am/D' }, 2)
  assert.equal(custom.chosenName, 'Bm/E')
  assert.ok(chordNamesForVoicing(custom.voicing).some((n) => n.name === 'Bm/E'))
  // คอร์ดที่ตัวค้นหาก็หาท่าไม่ได้ (ชนิดที่ไม่รู้จัก) → เลื่อนทั้งท่าแทน
  const weird = transposeChord({ voicing: parseVoicing('X-3-2-0-1-0'), chosenName: 'Cwhatever' }, 2)
  assert.deepEqual(weird.voicing, parseVoicing('X-5-4-2-3-2'))
  // ลง 1 ครึ่งเสียงจากท่าที่มีสายเปิด → ต้องไม่ได้ช่องติดลบ
  const down = transposeChord({ voicing: parseVoicing('X-0-2-2-1-0'), chosenName: 'Am' }, -1)
  assert.equal(down.chosenName, 'G#m')
  assert.ok(down.voicing.every((fret) => fret >= -1))
  // ทุกคอร์ดมาตรฐาน ขึ้น/ลงทุกระยะ → ได้ท่าที่ตัวหาชื่อเรียกชื่อตรง
  const broken = []
  for (const chord of STANDARD_CHORDS) {
    for (let semitones = -11; semitones <= 11; semitones++) {
      const result = transposeChord({ voicing: chord.voicing, chosenName: chord.name }, semitones)
      const names = result ? chordNamesForVoicing(result.voicing).map((n) => n.name) : []
      if (!result || !names.includes(result.chosenName)) broken.push(`${chord.name} ${semitones}`)
    }
  }
  assert.deepEqual(broken, [])
  assert.equal(transposeKey('A minor', 3), 'C minor')
  assert.equal(transposeKey(null, 3), null)
  assert.equal(capoForTranspose(0, 2), 2)
  assert.equal(capoForTranspose(0, -1), null)
})

test('แท็บกีตาร์จากทำนอง: ทุกตำแหน่งให้โน้ตถูก มือขยับน้อย และเขียนเป็นแท็บได้', async () => {
  const { melodyToTab, formatTab } = await import('../src/lib/music/tab.js')
  const { TUNING } = await import('../src/lib/music/guitar.js')
  const melody = [57, 60, 64, 62, 60, 57, 55, 57] // A3 C4 E4 D4 C4 A3 G3 A3
  const tab = melodyToTab(melody)
  tab.forEach((note) => assert.equal(TUNING[note.string] + note.fret, note.midi))
  // อยู่แถวหัวกีตาร์ (ช่องต่ำ) ไม่กระโดดไปมา
  assert.ok(Math.max(...tab.map((n) => n.fret)) <= 5, JSON.stringify(tab))
  const text = formatTab(tab)
  assert.equal(text.split('\n').length, 6)
  assert.ok(text.startsWith('e|'))
  // โน้ตต่ำกว่าสาย E ต่ำสุด เล่นไม่ได้ → string null แต่ไม่พัง
  assert.equal(melodyToTab([30, 57])[0].string, null)
})

test('แนะนำคอร์ดจากทำนอง: ทำนองที่ไล่โน้ตในคอร์ด Am F C G → ได้ Am F C G', async () => {
  const { suggestChords } = await import('../src/lib/music/harmonize.js')
  // ห้องละ 4 จังหวะที่ 120 BPM (2 วินาที) ร้องโน้ตในคอร์ดของห้องนั้นวนไป
  const progression = [
    [57, 60, 64, 60], // Am: A C E C
    [53, 57, 60, 57], // F: F A C A
    [60, 64, 67, 64], // C: C E G E
    [55, 59, 62, 59], // G: G B D B
  ]
  const melody = progression.flatMap((notes, bar) => notes.map((midi, beat) => ({ midi, start: bar * 2 + beat * 0.5, duration: 0.45 })))
  const minor = suggestChords(melody, 'A minor', 120).map((c) => c.name)
  assert.deepEqual(minor, ['Am', 'F', 'C', 'G'])
  // คีย์ C major (โน้ตชุดเดียวกัน) ก็ต้องได้คอร์ดเดิม
  assert.deepEqual(suggestChords(melody, 'C major', 120).map((c) => c.name), ['Am', 'F', 'C', 'G'])
  // ไม่รู้คีย์ / ไม่มีทำนอง → ไม่เดา
  assert.deepEqual(suggestChords(melody, null, 120), [])
  assert.deepEqual(suggestChords([], 'A minor', 120), [])
})

test('แนะนำคอร์ด: ไม่รู้ BPM ใช้ทีละ 2 วินาที และทุกคอร์ดอยู่ในคีย์', async () => {
  const { suggestChords } = await import('../src/lib/music/harmonize.js')
  const melody = [62, 65, 69, 65, 67, 71, 74, 71].map((midi, i) => ({ midi, start: i * 0.5, duration: 0.45 }))
  const chords = suggestChords(melody, 'C major', null)
  assert.equal(chords.length, 2)
  const inKey = new Set(['C', 'Dm', 'Em', 'F', 'G', 'Am'])
  assert.ok(chords.every((c) => inKey.has(c.name)), chords.map((c) => c.name).join())
  assert.deepEqual(chords.map((c) => c.name), ['Dm', 'G'])
})

test('หาท่ากีตาร์ที่จับได้จริงจากชุดโน้ต: โน้ตครบ เบสถูก นิ้วไม่เกิน 4 และเร็วพอ', async () => {
  const { findVoicings } = await import('../src/lib/music/voicingSearch.js')
  const { chordPitchClasses } = await import('../src/lib/music/chordNames.js')
  const { voicingToMidi } = await import('../src/lib/music/guitar.js')
  const started = Date.now()
  for (const name of ['C', 'Am', 'Cadd9', 'Dm9', 'G7', 'Am/D', 'Fmaj7', 'E7#9', 'Bm7b5']) {
    const target = chordPitchClasses(name)
    const found = findVoicings(target.tones, target.bass)
    assert.ok(found.length > 0, `ไม่เจอท่าของ ${name}`)
    for (const voicing of found) {
      const midi = voicingToMidi(voicing)
      const pcs = new Set(midi.map((m) => ((m % 12) + 12) % 12))
      assert.deepEqual([...pcs].sort(), [...target.tones].sort(), `${name} ${formatVoicing(voicing)} โน้ตไม่ตรง`)
      if (target.bass != null) assert.equal(Math.min(...midi) % 12, target.bass, `${name} เบสไม่ตรง`)
    }
  }
  // ท่าแรกของ C ควรเป็นท่าเปิดคุ้นๆ (X-3-2-0-1-0)
  const c = chordPitchClasses('C')
  assert.equal(formatVoicing(findVoicings(c.tones, 0)[0]), 'X-3-2-0-1-0')
  assert.ok(Date.now() - started < 3000, 'ช้าเกินไป')
  assert.equal(chordPitchClasses('Hm'), null)
})

test('ค้นหาคอร์ดจากชื่อ: คอร์ดที่ไม่มีท่าสำเร็จรูปก็หาท่าให้ได้ (รวมคอร์ดเบสแยก)', () => {
  for (const name of ['Cadd9', 'Dm9', 'Am/D', 'G/B', 'Fmaj7#11', 'Esus2']) {
    const found = voicingsForChordName(name)
    assert.ok(found.length > 0, `ไม่เจอท่าของ ${name}`)
    for (const option of found) {
      assert.ok(chordNamesForVoicing(option.voicing).some((n) => n.name === option.name), `${name}: ${formatVoicing(option.voicing)} ชื่อไม่ตรง`)
    }
  }
  assert.equal(voicingsForChordName('G/B')[0].name, 'G/B')
})

test('ชื่อคอร์ดไม่งง: ไม่มี C5/E, ทรัยแอดกลับมาก่อนคอร์ด 6 ที่ขาดคู่ 5, ไม่มีชื่อซ้ำ', () => {
  const names = (pcs, bass) => nameChord(pcs, bass).map((n) => n.name)
  assert.deepEqual(names([0, 4, 7], 4), ['C/E'])
  assert.deepEqual(names([7, 11, 2], 11), ['G/B'])
  assert.equal(names([2, 5, 9], 5)[0], 'Dm/F')
  const amOverG = names([9, 0, 4, 7], 7)
  assert.equal(new Set(amOverG).size, amOverG.length)
  // เบสแยกที่เป็นคอร์ดเต็มยังอยู่ (Am/D ตาม SPEC)
  assert.ok(names([2, 9, 0, 4], 2).includes('Am/D'))
})
