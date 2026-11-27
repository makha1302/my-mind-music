// ตัวช่วยหาไฟล์สำหรับ register.mjs: ถ้า import ไฟล์ในโปรเจกต์แล้วหาไม่เจอ ลองเติม .js
export async function resolve(specifier, context, nextResolve) {
  try {
    return await nextResolve(specifier, context)
  } catch (error) {
    const relative = specifier.startsWith('./') || specifier.startsWith('../')
    if (!relative || /\.[a-z]+$/i.test(specifier)) throw error
    return nextResolve(`${specifier}.js`, context)
  }
}
