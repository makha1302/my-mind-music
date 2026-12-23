// Supabase ปลอมในหน่วยความจำ สำหรับเทสระบบซิงก์ (ทำเฉพาะส่วนที่ sync.js ใช้)
// - tables: แถวบน "คลาวด์" แยกตามตาราง (snake_case เหมือนของจริง)
// - files: ไฟล์ใน storage { 'bucket:path': blob }
// - calls: ประวัติการเรียก ไว้เช็กว่าซิงก์ทำอะไรไปบ้าง
// options.missing = ชื่อตารางที่ "ยังไม่ได้รัน SQL" (ตอบ error แบบ PostgREST)
// options.noColumns = { ตาราง: 'ช่อง' } ช่องที่ยังไม่ได้เพิ่มบนคลาวด์ (ลบออกจาก client.noColumns = รัน SQL แล้ว)
// options.onUpload(bucket, path) = แทรกโค้ดระหว่างอัปไฟล์ (จำลองผู้ใช้แก้ข้อมูลตอนกำลังอัป)
// options.reject(table, row) = คืน true ถ้าจะให้ฐานข้อมูลปฏิเสธแถวนี้ (จำลอง foreign key พัง) ทั้งชุดที่มีแถวนี้จะพังด้วย
export function createFakeSupabase({ userId = 'user-1', missing = [], noColumns = {}, onUpload, reject } = {}) {
  const tables = {}
  const files = {}
  const calls = []
  const missingSet = new Set(missing)

  const missingError = (table) => ({ code: 'PGRST205', message: `Could not find the table 'public.${table}' in the schema cache` })
  const rowsOf = (table) => (tables[table] ??= [])
  const pick = (row, columns) =>
    columns === '*' ? { ...row } : Object.fromEntries(columns.split(',').map((column) => [column, row[column]]))

  const client = {
    calls,
    tables,
    files,
    missing: missingSet,
    noColumns,
    session: { user: { id: userId } },
    auth: {
      getSession: async () => ({ data: { session: client.session } }),
    },
    from(table) {
      return {
        select(columns = '*') {
          return {
            order: () => ({
              range: async (from, to) => {
                calls.push(`select ${table} ${columns === '*' ? '*' : 'light'}`)
                if (missingSet.has(table)) return { data: null, error: missingError(table) }
                if (noColumns[table] && columns.split(',').includes(noColumns[table])) {
                  return { data: null, error: { code: '42703', message: `column ${table}.${noColumns[table]} does not exist` } }
                }
                const sorted = [...rowsOf(table)].sort((a, b) => (a.id < b.id ? -1 : 1))
                return { data: sorted.slice(from, to + 1).map((row) => pick(row, columns)), error: null }
              },
            }),
            in: async (_column, ids) => {
              calls.push(`select-in ${table} ${ids.length}`)
              return { data: rowsOf(table).filter((row) => ids.includes(row.id)).map((row) => pick(row, columns)), error: null }
            },
          }
        },
        async upsert(rows) {
          const list = [].concat(rows)
          calls.push(`upsert ${table} ${list.map((row) => row.id).join(',')}`)
          if (missingSet.has(table)) return { error: missingError(table) }
          if (noColumns[table] && list.some((row) => noColumns[table] in row)) {
            return { error: { code: 'PGRST204', message: `Could not find the '${noColumns[table]}' column of '${table}' in the schema cache` } }
          }
          if (reject && list.some((row) => reject(table, row))) {
            return { error: { code: '23503', message: 'insert or update violates foreign key constraint' } }
          }
          for (const row of list) {
            const existing = rowsOf(table).findIndex((r) => r.id === row.id)
            const stored = { user_id: userId, ...row }
            if (existing >= 0) tables[table][existing] = { ...tables[table][existing], ...stored }
            else rowsOf(table).push(stored)
          }
          return { error: null }
        },
        delete() {
          return {
            eq: async (_column, id) => {
              calls.push(`delete ${table} ${id}`)
              tables[table] = rowsOf(table).filter((row) => row.id !== id)
              return { error: null }
            },
          }
        },
      }
    },
    storage: {
      from(bucket) {
        return {
          async upload(path, blob) {
            calls.push(`upload ${bucket} ${path}`)
            await onUpload?.(bucket, path)
            files[`${bucket}:${path}`] = blob
            return { error: null }
          },
          async remove(paths) {
            for (const path of paths) {
              calls.push(`remove ${bucket} ${path}`)
              delete files[`${bucket}:${path}`]
            }
            return { error: null }
          },
          async download(path) {
            const blob = files[`${bucket}:${path}`]
            return blob ? { data: blob, error: null } : { data: null, error: { message: 'not found' } }
          },
        }
      },
    },
  }
  return client
}
