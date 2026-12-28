import fs from 'fs';
import path from 'path';

const target = path.resolve(process.cwd(), 'node_modules/@whiskeysockets/baileys/lib/Utils/validate-connection.js');
const MARK = '-aua';
const PATCHED = "(String(config.browser[2] || '').endsWith('-aua') || config.browser[1].toLocaleLowerCase().includes('android'))";
const ORIG = "config.browser[1].toLocaleLowerCase().includes('android')";

if (!fs.existsSync(target)) {
  console.warn('⚠ validate-connection.js غير موجود');
  process.exit(0);
}

let code = fs.readFileSync(target, 'utf8');
if (code.includes(MARK) && code.includes(PATCHED)) {
  console.log('✅ patch-aua مطبّق بالفعل');
  process.exit(0);
}

if (!code.includes(ORIG)) {
  console.warn('⚠ مش لاقي السطر الأصلي — التعديل متطبقش');
  process.exit(0);
}

code = code.replace(ORIG, PATCHED);
fs.writeFileSync(target, code, 'utf8');
console.log('✅ تم تطبيق patch-aua بنجاح');
