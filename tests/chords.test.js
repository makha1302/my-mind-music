import assert from 'node:assert/strict'
import { test } from 'node:test'
import { transposeChordName } from '../src/lib/music/chordNames.js'
import { chordDisplayName, chordNamesForVoicing, STANDARD_CHORDS } from '../src/lib/music/chords.js'
import { diagramWindow, formatVoicing, parseVoicing } from '../src/lib/music/guitar.js'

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
