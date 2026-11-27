import Dexie from 'dexie'

// ฐานข้อมูลในเครื่อง (IndexedDB) — เป็นที่เก็บหลักของแอป คลาวด์มาทีหลังในขั้น 1.5
export const db = new Dexie('my-mind-music')

// สตริงในแต่ละตารางคือ "คีย์หลัก, ตามด้วยฟิลด์ที่อยากค้นหาได้เร็ว"
// ฟิลด์อื่นเก็บได้หมดโดยไม่ต้องประกาศ
// ถ้าจะเปลี่ยนโครงสร้างทีหลัง ให้เพิ่ม db.version(2) ห้ามแก้ version(1) ที่ใช้ไปแล้ว
db.version(1).stores({
  // ข้อมูลคลิป (ไม่มีไฟล์เสียงในนี้ จะได้โหลดรายการเร็ว)
  clips: 'id, sessionId, folderId, status, createdAt',
  // ชิ้นเสียงระหว่างอัด ชิ้นละประมาณ 1 วินาที ลบทิ้งหลังประกอบเป็นไฟล์เต็มแล้ว
  chunks: '++id, clipId',
  // ไฟล์เสียงเต็มของแต่ละคลิป แยกตารางไว้เพราะไฟล์ใหญ่
  audio: 'clipId',
})

// ขั้น 1.2: เพิ่มโฟลเดอร์ ตารางเดิมไม่ต้องเขียนซ้ำ Dexie ยกมาให้เอง
db.version(2).stores({
  folders: 'id, createdAt',
})

// ขั้น 1.5: ค้นหาแถวที่ยังไม่ขึ้นคลาวด์ได้เร็ว (syncStatus 'local' = ยังไม่ขึ้น, 'synced' = ขึ้นแล้ว)
// แถวเดิมทุกแถวเป็น 'local' อยู่แล้ว ซิงก์ครั้งแรกเลยอัปของเก่าทั้งหมดขึ้นไปเอง
db.version(3).stores({
  clips: 'id, sessionId, folderId, status, createdAt, syncStatus',
  folders: 'id, createdAt, syncStatus',
})

// ขั้นที่ 4: ห้องแต่งเพลง
// ทุกแถวมี deleted (ลบแบบซ่อน) เพราะการลบต้องซิงก์ไปเครื่องอื่นด้วย ถ้าลบแถวทิ้งจริง เครื่องอื่นจะไม่รู้ว่าถูกลบ
// ไฟล์เสียงร้องเก็บในตาราง audio เดิม (คีย์ = id ของเสียงร้อง) ใช้ระบบอัดเดียวกับห้องไอเดีย
db.version(4).stores({
  // เพลง 1 เพลง: ชื่อ, key, capo, โน้ตพิมพ์, ลายมือ (handwriting เก็บเป็น JSON ไม่ต้องค้นหา)
  projects: 'id, updatedAt, syncStatus',
  // คลิปจากห้องไอเดียที่ผูกกับเพลง (หลายต่อหลาย)
  projectIdeas: 'id, projectId, clipId, syncStatus',
  // คอร์ดในทางเดินคอร์ด เรียงตาม position
  chordItems: 'id, projectId, syncStatus',
  // เสียงร้องที่อัดในหน้าโปรเจกต์
  vocals: 'id, projectId, status, syncStatus',
})
