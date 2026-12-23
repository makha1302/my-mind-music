import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { afterEach, test } from 'node:test'
import { contrast, DEFAULT_PENS, hexToHsl, hslToHex, INK, inkOn, loadPens, normalizeHex, PAPERS, savePens } from '../src/lib/ink.js'

const realStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
afterEach(() => {
  if (realStorage) Object.defineProperty(globalThis, 'localStorage', realStorage)
  else delete globalThis.localStorage
})
function fakeStorage(initial = {}) {
  const data = { ...initial }
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (key) => data[key] ?? null, setItem: (key, value) => (data[key] = value) },
  })
  return data
}

test('สีตั้งต้นทุกช่องอ่านออกบนกระดาษทุกแบบ', () => {
  for (const [paper, { background }] of Object.entries(PAPERS)) {
    for (const color of DEFAULT_PENS.slots) assert.ok(contrast(inkOn(color, paper), background) >= 3, `${color} บน ${paper}`)
    assert.ok(contrast(inkOn(INK, paper), background) >= 7, `หมึกปกติบน ${paper}`)
  }
})

test('สีที่เลือกเอง: ใช้ตามจริง ยกเว้นกลืนกับกระดาษถึงจะปรับ', () => {
  assert.equal(inkOn('#3f7fbf', 'light'), '#3f7fbf')
  assert.equal(inkOn('#3f7fbf', 'dark'), '#3f7fbf')
  for (const [color, paper] of [['#faf8f4', 'light'], ['#ffffff', 'light'], ['#2a1f19', 'dark'], ['#000000', 'dark'], ['#ffffff', 'white']]) {
    const shown = inkOn(color, paper)
    assert.notEqual(shown, color)
    assert.ok(contrast(shown, PAPERS[paper].background) >= 1.7, `${color} บน ${paper}`)
  }
  assert.equal(inkOn('red', 'light'), 'red', 'ไม่ใช่ hex = ไม่แตะ')
  assert.equal(inkOn('#ffffff'), '#ffffff', 'ไม่บอกกระดาษ = สีจริง')
})

test('แปลงสี hex ↔ HSL ไปกลับได้สีเดิม และอ่านรหัสสีที่พิมพ์ได้หลายแบบ', () => {
  for (const hex of ['#a98b76', '#bfa28c', '#f3e4c9', '#babf94', '#000000', '#ffffff', '#ff0000', '#0000ff']) assert.equal(hslToHex(hexToHsl(hex)), hex)
  assert.equal(normalizeHex(' BABF94 '), '#babf94')
  assert.equal(normalizeHex('#abc'), '#aabbcc')
  for (const bad of ['', null, '#12', 'green', '#12345g']) assert.equal(normalizeHex(bad), null)
})

test('ช่องสีจำไว้ในเครื่อง ค่าเสียกลับเป็นสีตั้งต้นเฉพาะช่องนั้น', () => {
  fakeStorage()
  assert.deepEqual(loadPens(), DEFAULT_PENS)
  const mine = { slots: [INK, '#7d8a55', '#38bdf8', '#facc15'], slot: 1, highlighter: '#babf94' }
  savePens(mine)
  assert.deepEqual(loadPens(), mine)
  fakeStorage({ penColors: JSON.stringify({ slots: ['พัง', '#123456'], slot: 9 }) })
  assert.deepEqual(loadPens(), { ...DEFAULT_PENS, slots: [INK, '#123456', '#38bdf8', '#facc15'] })
  fakeStorage({ penColors: '{พัง' })
  assert.deepEqual(loadPens(), DEFAULT_PENS)
})

// อ่านค่าสีจาก index.css จริง: แก้ธีมแล้วตัวหนังสือจางเกินอ่าน เทสนี้จะบอก
test('ธีมทั้งสอง: ตัวหนังสือตัดกับพื้นพอให้อ่านสบาย (WCAG AA 4.5)', () => {
  const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8')
  const colors = (block) => Object.fromEntries([...block.matchAll(/--color-([\w-]+):\s*(#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]))
  const [light, dark] = css.split(':root[data-theme="dark"]')
  const themes = { light: colors(light) }
  themes.dark = { ...themes.light, ...colors(dark) }
  const pairs = [
    ...['neutral-100', 'neutral-200', 'neutral-300', 'neutral-400', 'red-400', 'amber-200', 'amber-400', 'green-400'].flatMap((text) => [[text, 'neutral-950'], [text, 'neutral-900']]),
    ...['neutral-100', 'neutral-300', 'neutral-400', 'red-400'].map((text) => [text, 'neutral-800']),
    ['neutral-500', 'neutral-950'],
    ['neutral-500', 'neutral-900'],
    ['on-primary', 'primary'],
    ['on-select', 'select'],
  ]
  for (const [name, theme] of Object.entries(themes)) {
    for (const [text, back] of pairs) {
      const ratio = contrast(theme[text], theme[back])
      assert.ok(ratio >= 4.5, `${name}: ${text} บน ${back} = ${ratio.toFixed(2)}`)
    }
    assert.equal(theme['neutral-900'], PAPERS[name].background, `สีกระดาษใน ink.js ตรงกับธีม ${name}`)
  }
})
