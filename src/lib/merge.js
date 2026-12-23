import { docPages, FIRST_PAGE, normalizeDoc } from './handwriting'

// รวมเพลงที่ถูกแก้จากสองเครื่องพร้อมกัน (เช่น ไอแพดเขียนเนื้อตอนออฟไลน์ มือถือเปลี่ยนชื่อเพลง)
//
// ก่อนหน้านี้ใช้ "ใครเซฟทีหลังชนะทั้งเพลง" → ของอีกเครื่องหายทั้งหมด แม้จะแก้คนละส่วน
// ตอนนี้แต่ละเครื่องจำ "ฐาน" = หน้าตาเพลงบนคลาวด์ตอนซิงก์ครั้งล่าสุด (syncedBase) ไว้ในเครื่อง
// พอเจอว่าทั้งเราและคลาวด์แก้หลังจากฐาน → เทียบทีละช่อง (เหมือน git merge):
// - ฝั่งไหนไม่ได้แก้ช่องนั้น (ยังเท่าฐาน) → เอาของฝั่งที่แก้
// - แก้ทั้งคู่ → ชื่อ/คีย์/capo/BPM เอาของที่แก้ทีหลัง, โน้ตพิมพ์ต่อกันทั้งสองฉบับ,
//   ลายมือรวมทีละหน้า (หน้าที่แก้ทั้งคู่ = เก็บทั้งสองฉบับเป็นคนละหน้า ไม่ทิ้งของใคร)
// เพลงที่ยังไม่เคยจำฐาน (ซิงก์ก่อนมีระบบนี้) → ทำเหมือนทุกช่องแก้ทั้งคู่ (ปลอดภัยไว้ก่อน ไม่ทิ้งของ)

// ลายนิ้วมือของหน้า (สั้นๆ ไว้เทียบว่าหน้าเปลี่ยนไหม ไม่ต้องเก็บทั้งหน้าซ้ำ)
function pageHash(page) {
  const text = JSON.stringify([page.strokes, page.texts])
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return `${text.length}:${(hash >>> 0).toString(16)}`
}

function handwritingBase(doc) {
  if (!doc) return null
  const pages = {}
  for (const page of docPages(doc)) pages[page.id] = pageHash(page)
  return { rev: normalizeDoc(doc).rev ?? null, pages }
}

// ฐาน = ค่าของแถวตอนที่ตรงกับคลาวด์ (เก็บไว้ในแถวในเครื่อง ไม่ส่งขึ้นคลาวด์)
// ช่องที่ไม่มีค่า ถือว่าเป็นค่าตั้งต้น (แถวเก่า/แถวจากคลาวด์อาจไม่มีบางช่อง) จะได้เทียบกันตรง
const FIELDS = {
  title: (row) => row.title ?? '',
  key: (row) => row.key ?? null,
  capo: (row) => row.capo ?? 0,
  bpm: (row) => row.bpm ?? null,
  notesText: (row) => row.notesText ?? '',
  deleted: (row) => Boolean(row.deleted),
}

export function projectBase(row) {
  const base = { updatedAt: row.updatedAt, handwriting: handwritingBase(row.handwriting) }
  for (const [field, read] of Object.entries(FIELDS)) base[field] = read(row)
  return base
}

// คลาวด์ถูกแก้จากเครื่องอื่นตั้งแต่เราซิงก์ล่าสุดไหม
export function remoteChangedSinceBase(local, remote) {
  return local.syncedBase ? remote.updatedAt !== local.syncedBase.updatedAt : remote.updatedAt > local.updatedAt
}

const NOTES_DIVIDER = '— แก้พร้อมกันจากอีกเครื่อง (รวมไว้ให้ ไม่ให้หาย) —'

export function mergeNotes(local, remote) {
  if (!local.trim()) return remote
  if (!remote.trim() || remote.includes(local)) return remote.trim() ? remote : local
  if (local.includes(remote)) return local
  return `${remote}\n\n${NOTES_DIVIDER}\n${local}`
}

// ลายมือ: เริ่มจากหน้าของคลาวด์ แล้วใส่ของเครื่องเราทีละหน้า
// - หน้าเดียวกัน (id เดียวกัน) เราไม่ได้แก้ → ของคลาวด์ / คลาวด์ไม่ได้แก้ → ของเรา (แทนที่ตรงที่เดิม)
// - แก้ทั้งคู่ → เก็บของคลาวด์ไว้ที่เดิม แล้วต่อของเราเป็นหน้าใหม่ท้ายเล่ม
// - หน้าที่มีแค่ฝั่งเรา (เราเพิ่มเอง) → ต่อท้าย ถ้าคลาวด์ลบหน้านั้นทิ้งแต่เราไม่ได้แก้ → ไม่เอากลับมา
export function mergeHandwriting(localDoc, remoteDoc, base) {
  if (!localDoc) return remoteDoc
  if (!remoteDoc) return localDoc
  const localRev = normalizeDoc(localDoc).rev
  const remoteRev = normalizeDoc(remoteDoc).rev
  if (localRev && localRev === remoteRev) return remoteDoc
  if (base && localRev && localRev === base.rev) return remoteDoc
  if (base && remoteRev && remoteRev === base.rev) return localDoc

  const basePages = base?.pages ?? {}
  const merged = docPages(remoteDoc).map((page) => ({ ...page }))
  const extra = []
  for (const page of docPages(localDoc)) {
    const localHash = pageHash(page)
    const index = merged.findIndex((p) => p.id === page.id)
    if (index >= 0) {
      const remoteHash = pageHash(merged[index])
      if (localHash === remoteHash || localHash === basePages[page.id]) continue
      if (remoteHash === basePages[page.id]) {
        merged[index] = { ...page }
        continue
      }
      if (page.strokes.length || page.texts.length) extra.push({ ...page, id: crypto.randomUUID() })
      continue
    }
    // คลาวด์ไม่มีหน้านี้: ถ้าเคยอยู่ในฐานแล้วเราไม่ได้แก้ = อีกเครื่องลบทิ้ง → ปล่อยไป
    if (basePages[page.id] === localHash) continue
    if (page.strokes.length || page.texts.length) extra.push({ ...page })
  }
  const pages = [...merged, ...extra]
  const [first, ...more] = pages
  const remoteFull = normalizeDoc(remoteDoc)
  const result = { ...remoteFull, strokes: first.strokes, texts: first.texts, rev: crypto.randomUUID() }
  delete result.more
  delete result.pageId
  if (first.id !== FIRST_PAGE) result.pageId = first.id
  if (more.length) result.more = more
  return result
}

// รวมเพลง 1 เพลง คืนเฉพาะช่องข้อมูล (ระบบซิงก์ใส่ updatedAt/syncStatus/ฐานใหม่ให้เอง)
export function mergeProject(local, remote) {
  const base = local.syncedBase ?? null
  const localNewer = local.updatedAt > remote.updatedAt
  const pick = (field, resolve) => {
    const mine = FIELDS[field](local)
    const theirs = FIELDS[field](remote)
    if (Object.is(mine, theirs)) return theirs
    // อ่านฐานด้วยกติกาเดียวกัน: ฐานเก่าที่จดไว้ก่อนมีช่องนี้ = ค่าตั้งต้น
    const was = base && FIELDS[field](base)
    if (base && Object.is(was, mine)) return theirs
    if (base && Object.is(was, theirs)) return mine
    if (resolve) return resolve(mine, theirs)
    return localNewer ? mine : theirs
  }
  return {
    ...remote,
    title: pick('title'),
    key: pick('key'),
    capo: pick('capo'),
    // คลาวด์ยังไม่มีช่อง BPM (ยังไม่รัน 0003) → ไม่แตะของในเครื่อง
    ...('bpm' in remote ? { bpm: pick('bpm') } : {}),
    // อีกเครื่องลบเพลง (ลบ = ซ่อน กู้คืนได้จากถังขยะ) → ตามกติกาปกติ ไม่ต้องกรณีพิเศษ
    deleted: pick('deleted'),
    notesText: pick('notesText', mergeNotes),
    handwriting: mergeHandwriting(local.handwriting, remote.handwriting, base?.handwriting),
  }
}
