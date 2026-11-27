// สคริปต์เทียบรูปแบบคีย์ (key profile) 3 แบบกับเสียงฮัมสังเคราะห์ 48 คลิป (ไม่ใช่เทส)
// รัน: node tests/tune-key.mjs
import { extractFeatures } from '../src/lib/analysis/features.js'
import { detectKey, KEY_PROFILES } from '../src/lib/analysis/key.js'
import { formatKey, relativeKey, sameKey } from '../src/lib/music/notes.js'
import { makeMelody, renderHum, seededRandom } from './helpers/synthHum.js'

const clips = []
let seed = 500
for (let i = 0; i < 48; i++) {
  const random = seededRandom(seed++)
  const key = { tonic: i % 12, mode: i % 24 < 12 ? 'major' : 'minor' }
  const notes = makeMelody({ tonicMidi: 48 + key.tonic, mode: key.mode, bars: 6 + Math.floor(random() * 6), random })
  const samples = renderHum(notes, { bpm: 70 + random() * 80, random, detuneCents: (random() - 0.5) * 60 })
  clips.push({ key, features: extractFeatures(samples, 44100) })
}

for (const profile of Object.keys(KEY_PROFILES)) for (const weighting of ['duration', 'log', 'notes']) {
  const tally = { exact: 0, relative: 0, wrong: 0 }
  const misses = []
  for (const clip of clips) {
    const found = detectKey(clip.features, { profile, weighting }).key
    if (sameKey(found, clip.key)) tally.exact++
    else if (sameKey(found, relativeKey(clip.key))) tally.relative++
    else {
      tally.wrong++
      misses.push(`${formatKey(clip.key)}→${formatKey(found)}`)
    }
  }
  console.log(`${profile} / ${weighting}`.padEnd(22), JSON.stringify(tally), misses.slice(0, 6).join(' | '))
}
