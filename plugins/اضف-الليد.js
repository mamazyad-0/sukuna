// plugins/اضف-الليد.js
// .اضف-الليد — يعرضلك الملفات اللي فيها قوائم مطورين، وبعد ما توافق يضيف الـ LID ويرفع على GitHub

import fs from 'fs';
import path from 'path';
import axios from 'axios';

const GITHUB_TOKEN  = process.env.GITHUB_TOKEN;
const GITHUB_REPO   = process.env.GITHUB_REPO || 'mamazyad-0/sukuna';
const GITHUB_BRANCH = 'main';

const OWNER_NUMBERS = [
  '201500017852',
  '201016855501',
  '93502276903089',
  '108491427594243',
];
const dig = j => String(j || '').split('@')[0].split(':')[0].replace(/\D/g, '');
const isAllowed = j => OWNER_NUMBERS.includes(dig(j));

async function isSuperOwner(m, conn) {
  const k = m.key || {};
  const cands = [m.sender, k.participant, k.participantAlt, k.participantPn];
  if (!m.isGroup && !k.fromMe && !m.fromMe) cands.push(k.remoteJid, k.remoteJidAlt);
  if (cands.some(isAllowed)) return true;
  if (m.isGroup && cands.some(j => String(j || '').endsWith('@lid'))) {
    try {
      const meta = await conn.groupMetadata(m.chat);
      const ids = cands.filter(Boolean).map(dig);
      const p = (meta.participants || []).find(p =>
        [p.id, p.lid, p.jid].some(x => x && ids.includes(dig(x)))
      );
      if (p && [p.phoneNumber, p.jid, p.id].some(x => x && String(x).endsWith('@s.whatsapp.net') && isAllowed(x))) return true;
    } catch {}
  }
  return false;
}

const reply = async (m, conn, text) => {
  try { await conn.sendMessage(m.chat, { text }, { quoted: m }); }
  catch { await conn.sendMessage(m.chat, { text }).catch(() => {}); }
};

const getFileSha = async (filePath) => {
  try {
    const res = await axios.get(
      `https://api.github.com/repos/${GITHUB_REPO}/contents/${filePath}`,
      { headers: { Authorization: `token ${GITHUB_TOKEN}`, Accept: 'application/vnd.github.v3+json' }, params: { ref: GITHUB_BRANCH } }
    );
    return res.data.sha;
  } catch (err) {
    if (err.response?.status === 404) return null;
    throw err;
  }
};

const saveToGithub = async (filePath, content) => {
  const sha = await getFileSha(filePath);
  const body = {
    message: sha ? `update ${filePath} via bot` : `create ${filePath} via bot`,
    content: Buffer.from(content).toString('base64'),
    branch: GITHUB_BRANCH
  };
  if (sha) body.sha = sha;
  await axios.put(`https://api.github.com/repos/${GITHUB_REPO}/contents/${filePath}`, body, {
    headers: { Authorization: `token ${GITHUB_TOKEN}`, Accept: 'application/vnd.github.v3+json' }
  });
};

const LID = '108491427594243';
const LID_FULL = `${LID}@lid`;

const ARRAY_VARS = [
  'OWNERS', 'OWNER_IDS', 'OWNER_NUMBERS', 'allowedNumbers',
  'developers', 'ONLY_IDS', 'TARGET_LIDS',
];

function findArrays(content) {
  const found = [];
  for (const v of ARRAY_VARS) {
    const re = new RegExp(`(const|let|var)\\s+${v}\\s*=\\s*\\[`, 'm');
    if (re.test(content) && !content.includes(LID)) found.push(v);
  }
  return found;
}

function tryAddLid(content) {
  let out = content;
  let added = false;
  for (const v of ARRAY_VARS) {
    const re = new RegExp(`(const|let|var)\\s+${v}\\s*=\\s*\\[([\\s\\S]*?)\\]`, 'm');
    const match = out.match(re);
    if (!match) continue;
    if (match[2].includes(LID)) continue;

    const inside = match[2];
    let newInside;
    if (inside.trim().length === 0) {
      newInside = `'${LID_FULL}', '${LID}'`;
    } else {
      const trailingComma = /,\s*$/.test(inside);
      const trimmed = inside.replace(/,\s*$/, '');
      const sep = trimmed.trim().length ? ', ' : '';
      newInside = trailingComma
        ? `${trimmed},\n  '${LID_FULL}',\n  '${LID}',\n`
        : `${trimmed}${sep}'${LID_FULL}', '${LID}'`;
    }
    out = out.replace(re, `${match[1]} ${v} = [${newInside}]`);
    added = true;
  }
  return { out, added };
}

// pending jobs للانتظار من المستخدم
if (!global.lidJobs) global.lidJobs = new Map();

const handler = async (m, { conn, command }) => {
  if (!(await isSuperOwner(m, conn))) return reply(m, conn, '❌ للمطور الأساسي فقط.');

  // لو المستخدم رد بموافقة
  if (/^(تأكيد|تاكيد|confirm)$/i.test(command)) {
    const job = [...global.lidJobs.values()].find(j => j.chat === m.chat && j.sender === m.sender);
    if (!job) return reply(m, conn, '❌ مفيش طلب معلق.');
    if (!job.files.length) return reply(m, conn, 'ℹ️ مفيش ملفات محتاجة تعديل.');

    await reply(m, conn, `〘 ⏳ 〙 جاري التعديل والرفع...`);

    const changed = [];
    const githubErrs = [];
    const errors = [];

    for (const file of job.files) {
      const filePath = path.join('plugins', file);
      try {
        const content = fs.readFileSync(filePath, 'utf8');
        const { out, added } = tryAddLid(content);
        if (!added) continue;
        fs.writeFileSync(filePath, out, 'utf8');
        changed.push(file);
        try { await saveToGithub(filePath, out); }
        catch (e) { githubErrs.push({ file, error: e.message }); }
      } catch (e) {
        errors.push({ file, error: e.message });
      }
    }

    global.lidJobs.delete(job.token);

    let msg = `✅ *تم إضافة الـ LID* \`${LID}\`\n\n`;
    msg += `📁 *عدد الملفات المعدلة:* ${changed.length}\n\n`;
    if (changed.length) msg += `📄 *الملفات:*\n` + changed.map((f, i) => `${i + 1}️⃣ ${f}`).join('\n') + '\n\n';
    if (errors.length) msg += `⚠️ *أخطاء:*\n` + errors.map(e => `- ${e.file}: ${e.error}`).join('\n') + '\n\n';
    if (githubErrs.length) msg += `⚠️ *أخطاء GitHub:*\n` + githubErrs.map(e => `- ${e.file}: ${e.error}`).join('\n') + '\n\n';
    if (!githubErrs.length && changed.length) msg += `☁️ *تم الرفع على GitHub بنجاح!*`;
    return reply(m, conn, msg);
  }

  // لو المستخدم قال إلغاء
  if (/^(الغاء|إلغاء|cancel)$/i.test(command)) {
    const job = [...global.lidJobs.values()].find(j => j.chat === m.chat && j.sender === m.sender);
    if (job) global.lidJobs.delete(job.token);
    return reply(m, conn, '✅ تم الإلغاء.');
  }

  // فلترة أولية
  const files = fs.readdirSync('plugins').filter(f => f.endsWith('.js'));
  const targets = [];

  for (const file of files) {
    const content = fs.readFileSync(path.join('plugins', file), 'utf8');
    if (content.includes(LID)) continue;
    const found = findArrays(content);
    if (found.length) targets.push({ file, vars: found });
  }

  if (!targets.length) {
    return reply(m, conn, `ℹ️ مفيش ملفات فيها قوائم مطورين ناقصة الـ LID.`);
  }

  const token = Math.random().toString(36).slice(2, 8);
  global.lidJobs.set(token, {
    token, chat: m.chat, sender: m.sender,
    files: targets.map(t => t.file), createdAt: Date.now()
  });

  let list = `📋 *الأوامر اللي هتتعدل (${targets.length}):*\n\n`;
  targets.forEach((t, i) => {
    list += `${i + 1}️⃣ *${t.file}* → [${t.vars.join(', ')}]\n`;
  });
  list += `\n🔹 عايز أضيف الـ LID \`${LID}\` في الملفات دي؟\n`;
  list += `اكتب *تأكيد* عشان أكمل، أو *الغاء* عشان ألغي.`;

  await reply(m, conn, list);
};

handler.help = ['اضف-الليد'];
handler.tags = ['owner'];
handler.command = /^(اضف-الليد|addlid|add-lid|تأكيد|تاكيد|confirm|الغاء|إلغاء|cancel)$/i;
handler.owner = true;

export default handler;