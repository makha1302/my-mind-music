import { useSyncExternalStore } from 'react'
import { baseType, fileExtension } from './audioFile'
import { db } from './db'
import { mergeProject, projectBase, remoteChangedSinceBase } from './merge'
import { supabase } from './supabase'

// ซิงก์ 1 รอบ = ขาลง (ดึงของจากเครื่องอื่น) แล้วตามด้วยขาขึ้น (ส่งของที่ยังเป็น syncStatus 'local')
// ในเครื่องยังเป็นที่เก็บหลัก ถ้าพังกลางทาง (เน็ตหลุด, แอปถูกปิด) รอบหน้าก็ทำต่อจากที่ค้าง
// ไฟล์เสียงไม่ถูกดึงลงมาตอนซิงก์ โหลดตอนกดฟังเท่านั้น (downloadAudio)
//
// ทุกตารางซิงก์ด้วยกติกาเดียวกัน ต่างกันแค่ "สเปก" ใน TABLES ข้างล่าง
// (ชื่อตารางในเครื่อง/บนคลาวด์, วิธีแปลงแถว, มีไฟล์เสียงไหม, คอลัมน์ไหนใหญ่)

// หลังแก้ข้อมูล รอแป๊บนึงก่อนส่ง เปลี่ยนชื่อหลายคลิปติดๆ กันจะได้ส่งรอบเดียว
const DEBOUNCE_MS = 2000

// ---------------------------------------------------------------------------
// แปลงแถวในเครื่อง (camelCase, เวลาเป็นมิลลิวินาที) ↔ แถวบนคลาวด์ (snake_case, timestamptz)
// ไม่ส่ง user_id ฐานข้อมูลใส่ให้เองจากคนที่ล็อกอิน
// ---------------------------------------------------------------------------

const toIso = (ms) => new Date(ms).toISOString()
const toMs = (iso) => Date.parse(iso)

const times = (row) => ({ created_at: toIso(row.createdAt), updated_at: toIso(row.updatedAt) })
const timesBack = (row) => ({ createdAt: toMs(row.created_at), updatedAt: toMs(row.updated_at) })

const TABLES = [
  // ห้องไอเดีย: โฟลเดอร์ต้องขึ้นก่อนคลิป เพราะคลิปอ้างถึงโฟลเดอร์ ถ้าคลิปขึ้นก่อน ฐานข้อมูลจะปฏิเสธ
  {
    local: () => db.folders,
    remote: 'idea_folders',
    toRow: (f) => ({ id: f.id, name: f.name, is_auto: f.isAuto, ...times(f) }),
    fromRow: (r) => ({ id: r.id, name: r.name, isAuto: r.is_auto, ...timesBack(r) }),
  },
  {
    local: () => db.clips,
    remote: 'idea_clips',
    bucket: 'idea-clips',
    // คลิปที่กำลังอัดอยู่ยังไม่ส่ง
    ready: (clip) => clip.status === 'done',
    toRow: (c) => ({
      id: c.id,
      session_id: c.sessionId,
      folder_id: c.folderId ?? null,
      name: c.name,
      storage_path: c.storagePath,
      mime_type: c.mimeType,
      duration: c.duration,
      bpm: c.bpm ?? null,
      key: c.key ?? null,
      ...times(c),
    }),
    fromRow: (r) => ({
      id: r.id,
      sessionId: r.session_id,
      folderId: r.folder_id,
      name: r.name,
      storagePath: r.storage_path,
      mimeType: r.mime_type,
      duration: r.duration,
      bpm: r.bpm,
      key: r.key,
      // เครื่องหมาย ? (ไม่แน่ใจ) เป็นของเครื่องที่วิเคราะห์ ถ้าแถวถูกแก้จากเครื่องอื่นมา ล้างทิ้ง
      bpmUnsure: false,
      keyUnsure: false,
      status: 'done', // บนคลาวด์มีแต่คลิปที่อัดเสร็จแล้ว
      ...timesBack(r),
    }),
  },

  // ห้องแต่งเพลง (ต้องรัน supabase/migrations/0002_songwriting_room.sql ก่อน ไม่งั้นข้ามไปเฉยๆ)
  // โปรเจกต์ต้องขึ้นก่อนตารางลูกที่อ้างถึงมัน
  {
    local: () => db.projects,
    remote: 'projects',
    // ลายมือใหญ่ ดึงเฉพาะเพลงที่บนคลาวด์ใหม่กว่าในเครื่อง ไม่ดึงทุกเพลงทุกรอบ
    lightColumns: 'id,title,key,capo,notes_text,deleted,created_at,updated_at',
    // ช่องที่เพิ่มทีหลัง (0003_song_bpm.sql) คลาวด์ยังไม่มี = ซิงก์ช่องอื่นไปก่อน
    optionalColumn: 'bpm',
    // แก้พร้อมกันสองเครื่อง → รวมทีละช่อง ไม่ใช่ใครทีหลังชนะทั้งเพลง (ดู lib/merge.js)
    base: projectBase,
    merge: mergeProject,
    toRow: (p) => ({
      id: p.id,
      title: p.title,
      key: p.key ?? null,
      capo: p.capo ?? 0,
      bpm: p.bpm ?? null,
      notes_text: p.notesText ?? '',
      handwriting: p.handwriting ?? null,
      deleted: Boolean(p.deleted),
      ...times(p),
    }),
    fromRow: (r) => ({
      id: r.id,
      title: r.title,
      key: r.key,
      capo: r.capo,
      ...('bpm' in r ? { bpm: r.bpm ?? null } : {}),
      notesText: r.notes_text,
      ...('handwriting' in r ? { handwriting: r.handwriting } : {}),
      deleted: r.deleted,
      ...timesBack(r),
    }),
  },
  {
    local: () => db.projectIdeas,
    remote: 'project_ideas',
    toRow: (l) => ({ id: l.id, project_id: l.projectId, idea_clip_id: l.clipId, deleted: Boolean(l.deleted), ...times(l) }),
    fromRow: (r) => ({ id: r.id, projectId: r.project_id, clipId: r.idea_clip_id, deleted: r.deleted, ...timesBack(r) }),
  },
  {
    local: () => db.chordItems,
    remote: 'chord_items',
    toRow: (c) => ({
      id: c.id,
      project_id: c.projectId,
      position: c.position,
      instrument: c.instrument,
      voicing: c.voicing,
      notes: c.notes,
      chosen_name: c.chosenName ?? null,
      capo_override: c.capoOverride ?? null,
      deleted: Boolean(c.deleted),
      ...times(c),
    }),
    fromRow: (r) => ({
      id: r.id,
      projectId: r.project_id,
      position: r.position,
      instrument: r.instrument,
      voicing: r.voicing,
      notes: r.notes,
      chosenName: r.chosen_name,
      capoOverride: r.capo_override,
      deleted: r.deleted,
      ...timesBack(r),
    }),
  },
  {
    local: () => db.vocals,
    remote: 'project_vocals',
    bucket: 'project-vocals',
    ready: (vocal) => vocal.status === 'done',
    toRow: (v) => ({
      id: v.id,
      project_id: v.projectId,
      name: v.name,
      storage_path: v.storagePath,
      mime_type: v.mimeType,
      duration: v.duration,
      deleted: Boolean(v.deleted),
      ...times(v),
    }),
    fromRow: (r) => ({
      id: r.id,
      projectId: r.project_id,
      name: r.name,
      storagePath: r.storage_path,
      mimeType: r.mime_type,
      duration: r.duration,
      status: 'done',
      deleted: r.deleted,
      ...timesBack(r),
    }),
  },
]

// ช่องที่คลาวด์ยังไม่มี (ชื่อตาราง → ชื่อช่อง) รู้ตอนขาลงของแต่ละรอบ
const missingColumns = new Map()

function toCloudRow(spec, row) {
  const cloudRow = spec.toRow(row)
  if (missingColumns.has(spec.remote)) delete cloudRow[missingColumns.get(spec.remote)]
  return cloudRow
}

// ฐานของแถวที่เพิ่งส่ง: ช่องที่คลาวด์ยังไม่มี นับว่ายังไม่ได้ขึ้น
function baseOfSent(spec, sent) {
  const missing = missingColumns.get(spec.remote)
  return spec.base(missing ? { ...sent, [missing]: null } : sent)
}

// ---------------------------------------------------------------------------
// ส่งขึ้น
// ---------------------------------------------------------------------------

// ตั้ง 'synced' เฉพาะแถวที่ไม่ถูกแก้ระหว่างส่ง (updatedAt ยังเท่าเดิม)
// ถ้าเปลี่ยนชื่อตอนกำลังอัปอยู่ ชื่อใหม่ยังเป็น 'local' แล้วจะถูกส่งรอบหน้า ไม่หาย
// ตารางที่รวมแบบทีละช่องได้ (spec.base) จำ "ฐาน" = ของที่เพิ่งส่งขึ้นไป ไว้เทียบตอนชนกันรอบหน้า
async function markSynced(spec, table, sentRows) {
  await db.transaction('rw', table, async () => {
    for (const sent of sentRows) {
      const current = await table.get(sent.id)
      if (current && current.updatedAt === sent.updatedAt) {
        await table.update(sent.id, { syncStatus: 'synced', ...(spec.base ? { syncedBase: baseOfSent(spec, sent) } : {}) })
      }
    }
  })
}

// แถวที่มีไฟล์เสียง: อัปไฟล์ครั้งเดียว (ถ้ายังไม่มี storagePath) แล้วค่อยส่งข้อมูลแถว
async function pushWithAudio(spec, table, row, userId) {
  let storagePath = row.storagePath
  // แถวที่ถูกลบไปแล้วไม่ต้องอัปไฟล์ ส่งแค่ว่าลบ
  if (!storagePath && !row.deleted) {
    const audio = await db.audio.get(row.id)
    if (!audio) throw new Error(`ไม่เจอไฟล์เสียงของ ${row.id}`)
    const path = `${userId}/${row.id}.${fileExtension(row.mimeType)}`
    // upsert = อัปซ้ำได้ ถ้ารอบก่อนอัปไฟล์สำเร็จแต่ยังไม่ทันจด storagePath ก็ไม่พัง
    const { error } = await supabase.storage
      .from(spec.bucket)
      .upload(path, audio.blob, { contentType: baseType(row.mimeType), upsert: true })
    if (error) throw error
    storagePath = path
    // จดทันที ถ้าขั้นต่อไปพัง รอบหน้าจะไม่อัปไฟล์ซ้ำ (ไม่แตะ updatedAt เพราะผู้ใช้ไม่ได้แก้อะไร)
    await table.update(row.id, { storagePath })
  }
  const { error } = await supabase.from(spec.remote).upsert(spec.toRow({ ...row, storagePath }))
  if (error) throw error
  await markSynced(spec, table, [row])
}

const BATCH = 200
// แถวที่ส่ง/ลบไม่สำเร็จในรอบนี้ (ข้ามไปแล้ว รอบหน้าลองใหม่)
let rowErrors = 0

async function push(spec, userId) {
  const table = spec.local()
  let rows = await table.where('syncStatus').equals('local').toArray()
  if (spec.ready) rows = rows.filter(spec.ready)
  if (rows.length === 0) return

  if (spec.bucket) {
    // ทีละแถว แถวไหนพังก็ข้ามไปแถวถัดไป รอบหน้าลองใหม่
    rows.sort((a, b) => a.createdAt - b.createdAt)
    for (const row of rows) {
      try {
        await pushWithAudio(spec, table, row, userId)
      } catch (error) {
        rowErrors++
        console.warn(`ส่ง ${spec.remote} ขึ้นคลาวด์ไม่สำเร็จ`, row.id, error)
      }
    }
    return
  }

  // ไม่มีไฟล์: ส่งรวดเดียวเป็นชุด (แค่ข้อความ)
  // ถ้าทั้งชุดถูกปฏิเสธ (เช่นมีแถวเดียวที่อ้างถึงคลิปที่ยังขึ้นไม่สำเร็จ) → ส่งทีละแถว ข้ามแถวที่เสีย
  // ไม่งั้นแถวเสียแถวเดียวจะทำให้ทุกแถวในตารางนี้ (และตารางถัดไป) ค้างไม่ได้ขึ้นตลอดไป
  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = rows.slice(i, i + BATCH)
    const { error } = await supabase.from(spec.remote).upsert(batch.map((row) => toCloudRow(spec, row)))
    if (!error) {
      await markSynced(spec, table, batch)
      continue
    }
    if (isMissingTable(error)) throw error
    for (const row of batch) {
      const { error: rowError } = await supabase.from(spec.remote).upsert(toCloudRow(spec, row))
      if (rowError) {
        rowErrors++
        console.warn(`ส่ง ${spec.remote} ขึ้นคลาวด์ไม่สำเร็จ`, row.id, rowError)
      } else {
        await markSynced(spec, table, [row])
      }
    }
  }
}

// ---------------------------------------------------------------------------
// ดึงลง
// ---------------------------------------------------------------------------

// ดึงทุกแถวทุกรอบ (แค่ข้อมูล ไม่มีไฟล์เสียง เบามาก)
// ไม่ดึงเฉพาะที่เปลี่ยน เพราะต้องพึ่งนาฬิกาแต่ละเครื่องให้ตรงกัน เพี้ยนนิดเดียวของก็ตกหล่น
// Supabase ส่งได้ทีละไม่เกิน 1,000 แถว เลยดึงเป็นหน้าๆ
const PAGE_SIZE = 1000

async function fetchAll(tableName, columns = '*') {
  const rows = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from(tableName)
      .select(columns)
      .order('id')
      .range(from, from + PAGE_SIZE - 1)
    if (error) throw error
    rows.push(...data)
    if (data.length < PAGE_SIZE) return rows
  }
}

// รวมของจากคลาวด์เข้าเครื่อง: ใครมี updatedAt ใหม่กว่าชนะ (last-write-wins)
// - ในเครื่องไม่มี → เพิ่ม
// - ในเครื่องใหม่กว่าหรือเท่ากัน → ไม่แตะ (ถ้ายังเป็น 'local' เดี๋ยวจะส่งขึ้นไปทับเอง)
// - คลาวด์ใหม่กว่า → ทับ แต่ไม่แตะฟิลด์ที่มีแค่ในเครื่อง เช่นไฟล์เสียงที่โหลดไว้แล้ว
// แถวที่เพิ่งสั่งลบในเครื่อง แต่ยังลบบนคลาวด์ไม่สำเร็จ → ข้าม ไม่งั้นจะเด้งกลับมา
// ตารางที่รวมทีละช่องได้ (spec.merge = เพลง) และในเครื่องมีของที่ยังไม่ได้ส่ง:
// - คลาวด์ไม่ได้ถูกแก้ตั้งแต่ซิงก์ล่าสุด → ของเราชนะ (แม้นาฬิกาเครื่องเราจะช้ากว่า) เดี๋ยวส่งขึ้นไป
// - คลาวด์ถูกแก้ด้วย → รวมสองฝั่ง เก็บเป็น 'local' แล้วส่งฉบับรวมขึ้นไป (อีกเครื่องจะได้ฉบับรวมด้วย)
async function mergeIntoLocal(spec, table, remoteRows) {
  const pendingDeletes = new Set(await db.deletions.toCollection().primaryKeys())
  const withBase = (row) => (spec.base ? { syncedBase: spec.base(row) } : {})
  await db.transaction('rw', table, async () => {
    for (const remote of remoteRows) {
      if (pendingDeletes.has(remote.id)) continue
      const local = await table.get(remote.id)
      if (!local) {
        await table.add({ ...remote, syncStatus: 'synced', ...withBase(remote) })
      } else if (spec.merge && local.syncStatus === 'local' && (local.syncedBase || remote.updatedAt > local.updatedAt)) {
        if (!remoteChangedSinceBase(local, remote)) continue
        await table.update(remote.id, {
          ...spec.merge(local, remote),
          updatedAt: Math.max(Date.now(), remote.updatedAt + 1, local.updatedAt + 1),
          syncStatus: 'local',
          ...withBase(remote),
        })
      } else if (remote.updatedAt > local.updatedAt) {
        await table.update(remote.id, { ...remote, syncStatus: 'synced', ...withBase(remote) })
      }
    }
  })
}

// แถวไหนบนคลาวด์ใหม่กว่า (หรือในเครื่องยังไม่มี) = ต้องรับมา
// + แถวที่เราแก้ค้างไว้แต่คลาวด์ก็ถูกแก้ตั้งแต่ซิงก์ล่าสุด (ต้องดึงเต็มมารวม แม้ของเราจะใหม่กว่า)
async function needsUpdate(table, remoteRows) {
  const locals = await table.bulkGet(remoteRows.map((r) => r.id))
  return remoteRows.filter((remote, i) => {
    const local = locals[i]
    if (!local || remote.updatedAt > local.updatedAt) return true
    return local.syncStatus === 'local' && Boolean(local.syncedBase) && remoteChangedSinceBase(local, remote)
  })
}

// เครื่องอื่นลบแถวไปแล้ว: เราดึงทุกแถวทุกรอบ แถวที่ในเครื่องเคยซิงก์แล้ว ('synced') แต่บนคลาวด์ไม่มีแล้ว = ถูกลบ
// ลบตามในเครื่องด้วย (รวมไฟล์เสียงที่โหลดไว้) แถวที่ยัง 'local' ไม่แตะ เพราะยังไม่เคยขึ้นไป
// กันพลาด: ทำเฉพาะตอนล็อกอินบัญชีเดิมกับรอบก่อน (ถ้าเพิ่งเปลี่ยนบัญชี ของในเครื่องเป็นของอีกบัญชี ห้ามลบ)
async function removeDeletedElsewhere(spec, table, remoteIds) {
  if (!mirrorDeletes) return
  const gone = await table.where('syncStatus').equals('synced').filter((row) => !remoteIds.has(row.id)).primaryKeys()
  if (gone.length === 0) return
  await db.transaction('rw', table, db.audio, db.peaks, async () => {
    await table.bulkDelete(gone)
    if (spec.bucket) {
      await db.audio.bulkDelete(gone)
      await db.peaks.bulkDelete(gone)
    }
  })
}

async function pull(spec) {
  const table = spec.local()
  if (!spec.lightColumns) {
    const rows = await fetchAll(spec.remote)
    await removeDeletedElsewhere(spec, table, new Set(rows.map((r) => r.id)))
    await mergeIntoLocal(spec, table, rows.map(spec.fromRow))
    return
  }
  // ตารางที่มีคอลัมน์ใหญ่ (ลายมือ): ดูก่อนว่าแถวไหนเปลี่ยน แล้วค่อยดึงเต็มเฉพาะแถวนั้น
  const light = (await fetchLight(spec)).map(spec.fromRow)
  if (!missingColumns.has(spec.remote)) await resendUnsentColumn(spec, table)
  await removeDeletedElsewhere(spec, table, new Set(light.map((r) => r.id)))
  const changed = await needsUpdate(table, light)
  for (let i = 0; i < changed.length; i += 50) {
    const ids = changed.slice(i, i + 50).map((r) => r.id)
    const { data, error } = await supabase.from(spec.remote).select('*').in('id', ids)
    if (error) throw error
    await mergeIntoLocal(spec, table, data.map(spec.fromRow))
  }
}

async function fetchLight(spec) {
  try {
    const rows = await fetchAll(spec.remote, `${spec.lightColumns},${spec.optionalColumn}`)
    missingColumns.delete(spec.remote)
    return rows
  } catch (error) {
    if (!isMissingColumn(error)) throw error
    missingColumns.set(spec.remote, spec.optionalColumn)
    return fetchAll(spec.remote, spec.lightColumns)
  }
}

// ค่าที่ตั้งไว้ตอนคลาวด์ยังไม่มีช่องนั้น (ฐานจดไว้ว่ายังไม่ได้ขึ้น) → พอมีช่องแล้ว ส่งใหม่ให้เอง
async function resendUnsentColumn(spec, table) {
  const column = spec.optionalColumn
  await db.transaction('rw', table, async () => {
    const unsent = await table
      .where('syncStatus')
      .equals('synced')
      .filter((row) => row[column] != null && row.syncedBase != null && row.syncedBase[column] == null)
      .toArray()
    for (const row of unsent) await table.update(row.id, { syncStatus: 'local', updatedAt: row.updatedAt + 1 })
  })
}

// บัญชีที่ซิงก์ล่าสุดในเครื่องนี้ (ใช้ตัดสินว่าลบตามเครื่องอื่นได้ไหม)
const LAST_USER_KEY = 'lastSyncUserId'
let mirrorDeletes = false

function lastSyncUser() {
  try {
    return localStorage.getItem(LAST_USER_KEY)
  } catch {
    return null
  }
}

function rememberSyncUser(userId) {
  try {
    localStorage.setItem(LAST_USER_KEY, userId)
  } catch {
    // จำไม่ได้ก็แค่ไม่ลบตามเครื่องอื่นในรอบหน้า
  }
}

// ลบตามคิวในเครื่อง (ดู deleteClip / deleteFolder ใน ideas.js)
// คลิปก่อนโฟลเดอร์ (ลูกก่อนแม่) ลบแถวไหนไม่สำเร็จ เก็บไว้ลองรอบหน้า
const DELETE_ORDER = ['idea_clips', 'idea_folders']

async function pushDeletions() {
  const queued = await db.deletions.toArray()
  queued.sort((a, b) => DELETE_ORDER.indexOf(a.remote) - DELETE_ORDER.indexOf(b.remote))
  for (const item of queued) {
    try {
      if (item.bucket && item.storagePath) {
        // ไม่สนถ้าไฟล์ไม่มีอยู่แล้ว (เช่นลบไปรอบก่อนแต่ยังไม่ทันลบแถว)
        await supabase.storage.from(item.bucket).remove([item.storagePath])
      }
      const { error } = await supabase.from(item.remote).delete().eq('id', item.id)
      if (error) throw error
      await db.deletions.delete(item.id)
    } catch (error) {
      rowErrors++
      console.warn('ลบบนคลาวด์ไม่สำเร็จ', item.remote, item.id, error)
    }
  }
}

// มีตารางแล้วแต่ยังไม่มีช่องที่ขอ (ต้องเช็กก่อน isMissingTable เพราะข้อความคล้ายกัน)
const isMissingColumn = (error) => error?.code === '42703' || error?.code === 'PGRST204'

// ตารางยังไม่ถูกสร้างบน Supabase (ยังไม่ได้รัน migration ใหม่) → ข้ามตารางนั้นไป ของรอในเครื่องก่อน
const isMissingTable = (error) => error?.code === 'PGRST205' || error?.code === '42P01' || /does not exist|schema cache/i.test(error?.message ?? '')

// คืนว่ารอบนี้เป็นยังไง (ใช้โชว์ในหน้าบัญชี)
async function runSync() {
  if (!navigator.onLine) return { skipped: 'offline' }
  // getSession อ่านจากในเครื่อง ไม่ต้องต่อเน็ต ยังไม่ล็อกอิน = ไม่ซิงก์ ของค้าง 'local' ไว้ก่อน
  const { data } = await supabase.auth.getSession()
  const userId = data.session?.user.id
  if (!userId) return { skipped: 'signedOut' }

  // ซิงก์ครั้งแรกของบัญชีนี้ในเครื่องนี้ → ยังไม่ลบตามเครื่องอื่น (รอบหน้าค่อยเริ่ม)
  mirrorDeletes = lastSyncUser() === userId
  rowErrors = 0

  // ลบตามคิวก่อนดึง ของที่ลบไปแล้วจะได้ไม่ถูกดึงกลับมา
  await pushDeletions()

  // ดึงก่อนส่ง: ขาขึ้นใช้ upsert ซึ่งทับคลาวด์โดยไม่ดูว่าบนคลาวด์ใหม่กว่าหรือเปล่า
  // ถ้าส่งก่อน เครื่องที่เพิ่งกลับมาออนไลน์จะส่งของเก่าไปทับของใหม่จากอีกเครื่อง แล้วสองเครื่องเห็นไม่ตรงกันตลอดไป
  // ดึงก่อน = ถ้าคลาวด์ใหม่กว่า ของในเครื่องถูกทับเป็น 'synced' ไปแล้ว ขาขึ้นก็จะไม่ส่งของเก่านั้น
  const available = []
  const missingTables = []
  for (const spec of TABLES) {
    try {
      await pull(spec)
      available.push(spec)
    } catch (error) {
      if (!isMissingTable(error)) throw error
      missingTables.push(spec.remote)
    }
  }
  // ตามลำดับใน TABLES (ตารางแม่ก่อนตารางลูก) ถ้าตารางแม่พัง หยุดรอบนี้ไว้ก่อน
  for (const spec of available) await push(spec, userId)
  rememberSyncUser(userId)
  return { missingTables, missingColumns: [...missingColumns.keys()], rowErrors }
}

// โหลดไฟล์เสียงที่มาจากเครื่องอื่น แล้วเก็บไว้ในเครื่อง ครั้งหน้าฟังได้แม้ไม่มีเน็ต
// bucket: 'idea-clips' (คลิป) หรือ 'project-vocals' (เสียงร้อง)
export async function downloadAudio(item, bucket = 'idea-clips') {
  if (!supabase || !item.storagePath) throw new Error('ไฟล์นี้ไม่มีบนคลาวด์')
  const { data, error } = await supabase.storage.from(bucket).download(item.storagePath)
  if (error) throw error
  // ห่อใหม่ให้มีชนิดไฟล์ที่ถูกต้อง Safari ต้องรู้ชนิดไฟล์ถึงจะเล่นได้
  const blob = new Blob([data], { type: baseType(item.mimeType) })
  await db.audio.put({ clipId: item.id, blob })
  return blob
}

// ---------------------------------------------------------------------------
// สั่งซิงก์
// ---------------------------------------------------------------------------

// สถานะการซิงก์ ให้หน้าบัญชีโชว์ (useSyncStatus)
// lastSyncedAt = ซิงก์สำเร็จครั้งล่าสุด (จำไว้ในเครื่อง ปิดแอปแล้วเปิดใหม่ยังรู้)
const LAST_SYNCED_KEY = 'lastSyncedAt'
let status = {
  running: false,
  lastSyncedAt: Number(safeGet(LAST_SYNCED_KEY)) || null,
  lastError: null,
  skipped: null,
  missingTables: [],
  missingColumns: [], // ชื่อตารางที่ยังขาดช่องใหม่
  rowErrors: 0,
}
const statusListeners = new Set()

function safeGet(key) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function setStatus(changes) {
  status = { ...status, ...changes }
  if (changes.lastSyncedAt) {
    try {
      localStorage.setItem(LAST_SYNCED_KEY, String(changes.lastSyncedAt))
    } catch {
      // ไม่เป็นไร
    }
  }
  statusListeners.forEach((listener) => listener())
}

export function useSyncStatus() {
  return useSyncExternalStore(
    (listener) => {
      statusListeners.add(listener)
      return () => statusListeners.delete(listener)
    },
    () => status,
  )
}

// วิ่งได้ทีละรอบเท่านั้น ถ้าถูกเรียกระหว่างวิ่ง จะวิ่งซ้ำอีกรอบตอนจบ ของที่เพิ่งแก้จะได้ไม่ตกรอบ
let running = null
let runAgain = false

export function syncNow() {
  if (!supabase) return Promise.resolve()
  if (running) {
    runAgain = true
    return running
  }
  setStatus({ running: true })
  running = (async () => {
    try {
      do {
        runAgain = false
        try {
          const result = await runSync()
          if (result.skipped) setStatus({ skipped: result.skipped, lastError: null })
          else setStatus({ ...result, skipped: null, lastError: null, lastSyncedAt: Date.now() })
        } catch (error) {
          // ซิงก์พังต้องไม่ทำให้แอปพัง แค่จดไว้ดู รอบหน้าลองใหม่
          console.warn('ซิงก์ไม่สำเร็จ', error)
          setStatus({ lastError: error.message || String(error), skipped: null })
        }
      } while (runAgain)
    } finally {
      running = null
      setStatus({ running: false })
    }
  })()
  return running
}

// เรียกหลังแก้ข้อมูลทุกครั้ง ไม่ต้องรอผล
let timer = null
export function requestSync(delay = DEBOUNCE_MS) {
  if (!supabase) return
  clearTimeout(timer)
  timer = setTimeout(syncNow, delay)
}

// ยกเลิกรอบที่ตั้งเวลาไว้ (ใช้ในเทสอัตโนมัติ ไม่ให้รอบค้างไปวิ่งตอนเทสถัดไป)
export function cancelScheduledSync() {
  clearTimeout(timer)
}

// ต่อจังหวะซิงก์อัตโนมัติ: เปิดแอป / ล็อกอิน / กลับเข้าแอป / เน็ตกลับมา
// คืนฟังก์ชันสำหรับเลิกฟัง
export function startAutoSync() {
  if (!supabase) return () => {}

  // INITIAL_SESSION = ตอนเปิดแอป, SIGNED_IN = เพิ่งล็อกอิน
  // ใช้ requestSync (ตั้งเวลา) ไม่เรียก supabase ตรงๆ ในนี้ เพราะเรียกใน callback นี้แล้วค้างได้
  const { data } = supabase.auth.onAuthStateChange((event) => {
    if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN') requestSync(0)
  })
  const onVisible = () => {
    if (document.visibilityState === 'visible') requestSync(0)
  }
  const onOnline = () => requestSync(0)

  document.addEventListener('visibilitychange', onVisible)
  window.addEventListener('online', onOnline)
  return () => {
    data.subscription.unsubscribe()
    document.removeEventListener('visibilitychange', onVisible)
    window.removeEventListener('online', onOnline)
  }
}
