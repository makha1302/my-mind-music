// ให้ Node อ่านไฟล์ในแอปที่ import แบบไม่ใส่นามสกุลได้ (Vite ยอม แต่ Node ไม่ยอม)
// เช่น import { db } from './db' → ลองหา ./db.js ให้
// ใช้กับ: node --import ./tests/helpers/register.mjs --test ...
import { register } from 'node:module'

register('./resolve-js.mjs', import.meta.url)
