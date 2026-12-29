// plugins/شوف.js — يفتح رسايل "مرة واحدة" (صورة / فيديو / صوت / ريكورد / نص) مع كاش قرصي

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { downloadContentFromMessage, downloadMediaMessage } from '@whiskeysockets/baileys';

// ───── الكاش ─────
const CACHE_DIR = path.resolve(process.cwd(), 'database', 'viewonce-cache');
const TTL_MS = 7 * 24 * 60 * 60 * 1000;   // أسبوع
const MAX_ITEMS = 400;
const MAX_BYTES = 64 * 1024 * 1024;        // 64MB
const DOWNLOAD_TIMEOUT = 45000;
const RECENT_KEEP_MS = 10 * 60 * 1000;
const PRUNE_EVERY = 25;

const MEDIA_TYPES = ['imageMessage', 'videoMessage', 'audioMessage'];
const WRAPPERS = [
  'viewOnceMessage',
  'viewOnceMessageV2',
  'viewOnceMessageV2Extension',
  'viewOnceMessageV3',
  'viewOnceMessageV4',
  'ephemeralMessage',
  'documentWithCaptionMessage',
  'editedMessage',
  'associatedChildMessage'
];

const quietLogger = {
  info() {}, debug() {}, warn() {}, trace() {}, error() {},
  child() { return this; }
};

const mem = globalThis.__voDiskMem || (globalThis.__voDiskMem = new Map());
const waiters = globalThis.__voDiskWaiters || (globalThis.__voDiskWaiters = new Map());
const recent = globalThis.__voDiskRecent || (globalThis.__voDiskRecent = new Map());
let storeCount = 0;

function withTimeout(promise, ms, label = 'timeout') {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout:' + label)), ms);
    timer.unref?.();
  });
  return Promise.race([Promise.resolve(promise), timeout]).finally(() => clearTimeout(timer));
}

function fileKey(id) {
  return crypto.createHash('sha1').update(String(id)).digest('hex');
}

function ensureDir() {
  try { fs.mkdirSync(CACHE_DIR, { recursive: true }); } catch {}
}

function slimMedia(media) {
  const out = {};
  if (!media || typeof media !== 'object') return out;
  for (const k of ['caption', 'mimetype', 'ptt', 'seconds', 'viewOnce', 'isViewOnce', 'fileName', 'pageCount', 'fileLength']) {
    const v = media[k];
    if (v !== undefined && (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean')) {
      out[k] = v;
    }
  }
  return out;
}

function trimMemory() {
  const now = Date.now();
  for (const [k, rec] of mem) {
    if (!rec || now - rec.ts > TTL_MS) mem.delete(k);
  }
  while (mem.size > MAX_ITEMS) {
    const oldest = mem.keys().next().value;
    if (oldest === undefined) break;
    mem.delete(oldest);
  }
  for (const [k, t] of recent) {
    if (now - t > RECENT_KEEP_MS) recent.delete(k);
  }
}

function pruneDisk() {
  try {
    ensureDir();
    const now = Date.now();
    for (const f of fs.readdirSync(CACHE_DIR)) {
      if (!f.endsWith('.json')) continue;
      const full = path.join(CACHE_DIR, f);
      try {
        const meta = JSON.parse(fs.readFileSync(full, 'utf8'));
        if (!meta || now - Number(meta.ts || 0) > TTL_MS) {
          fs.rmSync(full, { force: true });
          fs.rmSync(full.replace(/\.json$/, '.bin'), { force: true });
        }
      } catch {
        fs.rmSync(full, { force: true });
      }
    }
  } catch {}
}

function notifyWaiters(id, rec) {
  const set = waiters.get(id);
  if (!set) return;
  waiters.delete(id);
  for (const resolve of set) {
    try { resolve(rec); } catch {}
  }
}

async function storeViewOnce(id, mediaType, media, buffer, text = null) {
  try {
    if (!id || !mediaType) return;
    const hasBuf = buffer && buffer.length;
    const hasText = typeof text === 'string' && text.length > 0;
    if (!hasBuf && !hasText) return;
    if (hasBuf && buffer.length > MAX_BYTES) return;

    const rec = {
      id: String(id),
      mediaType,
      media: slimMedia(media),
      buffer: hasBuf ? Buffer.from(buffer) : null,
      text: hasText ? text : null,
      ts: Date.now()
    };
    mem.set(rec.id, rec);
    trimMemory();
    notifyWaiters(rec.id, rec);

    ensureDir();
    const k = fileKey(rec.id);
    fs.writeFileSync(path.join(CACHE_DIR, k + '.json'), JSON.stringify({
      id: rec.id,
      mediaType: rec.mediaType,
      media: rec.media,
      text: rec.text,
      ts: rec.ts
    }));
    if (hasBuf) fs.writeFileSync(path.join(CACHE_DIR, k + '.bin'), rec.buffer);
    if (++storeCount % PRUNE_EVERY === 0) pruneDisk();
  } catch {}
}

async function loadViewOnce(id) {
  try {
    if (!id) return null;
    const key = String(id);
    const hit = mem.get(key);
    if (hit && Date.now() - hit.ts <= TTL_MS) {
      return { mediaType: hit.mediaType, media: hit.media, buffer: hit.buffer, text: hit.text || null };
    }
    if (hit) mem.delete(key);

    const k = fileKey(key);
    const metaPath = path.join(CACHE_DIR, k + '.json');
    const binPath = path.join(CACHE_DIR, k + '.bin');
    if (!fs.existsSync(metaPath)) return null;

    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    if (!meta || Date.now() - Number(meta.ts || 0) > TTL_MS) return null;

    let buffer = null;
    if (fs.existsSync(binPath)) {
      const buf = fs.readFileSync(binPath);
      if (buf.length) buffer = buf;
    }
    const text = typeof meta.text === 'string' && meta.text.length ? meta.text : null;
    if (!buffer && !text) return null;

    const rec = { id: key, mediaType: meta.mediaType, media: meta.media || {}, buffer, text, ts: meta.ts };
    mem.set(key, rec);
    trimMemory();
    return { mediaType: rec.mediaType, media: rec.media, buffer: rec.buffer, text: rec.text };
  } catch {
    return null;
  }
}

async function waitForViewOnce(id, ms = 8000) {
  if (!id) return null;
  const cached = await loadViewOnce(id);
  if (cached) return cached;
  return new Promise((resolve) => {
    let set = waiters.get(id);
    if (!set) { set = new Set(); waiters.set(id, set); }
    let done = false;
    const finish = (v) => {
      if (done) return;
      done = true;
      set.delete(finish);
      if (!set.size) waiters.delete(id);
      resolve(v);
    };
    set.add(finish);
    const t = setTimeout(() => finish(null), ms);
    t.unref?.();
  });
}

function unwrapMessage(message) {
  let m = message;
  let wrapperSeen = false;
  const seen = new Set();
  for (let i = 0; i < 8 && m && typeof m === 'object'; i++) {
    if (seen.has(m)) break;
    seen.add(m);
    let next = null;
    for (const w of WRAPPERS) {
      if (m[w]?.message) {
        next = m[w].message;
        if (/viewonce/i.test(w)) wrapperSeen = true;
        break;
      }
    }
    if (!next) {
      const dyn = Object.keys(m).find(k => /viewonce/i.test(k) && m[k]?.message);
      if (dyn) { next = m[dyn].message; wrapperSeen = true; }
    }
    if (!next) break;
    m = next;
  }
  const mediaType = m ? MEDIA_TYPES.find(t => m[t] && typeof m[t] === 'object') : null;
  if (mediaType) return { mediaType, media: m[mediaType], text: null, wrapperSeen, inner: m };

  // نص مرة واحدة: extendedTextMessage أو conversation
  const ext = m?.extendedTextMessage;
  const text = ext?.text || (typeof m?.conversation === 'string' ? m.conversation : '');
  if (text) return { mediaType: 'text', media: ext || {}, text, wrapperSeen, inner: m };

  return { mediaType: null, media: null, text: null, wrapperSeen, inner: m || {} };
}

function isViewOnceMedia(unwrapped) {
  if (!unwrapped?.mediaType || !unwrapped.media) return false;
  if (unwrapped.wrapperSeen) return true;
  return Boolean(unwrapped.media.viewOnce === true || unwrapped.media.isViewOnce === true || unwrapped.media.contextInfo?.isViewOnce === true);
}

function captureIncoming(sock, message) {
  try {
    const id = message?.key?.id;
    if (id && message.key.isViewOnce && !message.message) {
      console.log('[شوف-كاش] رسالة مرة واحدة وصلت فاضية (واتساب مبعتش المحتوى):', id);
      return;
    }
    if (!id || !message?.message) return;
    if (mem.has(id)) return;

    const unwrapped = unwrapMessage(message.message);
    if (!isViewOnceMedia(unwrapped)) return;
    const { mediaType, media, text } = unwrapped;
    if (mediaType === 'text') {
      storeViewOnce(id, mediaType, media, null, text);
      console.log('[شوف-كاش] اتحفظ نص:', id);
      return;
    }
    if (!media?.mediaKey && !media?.directPath && !media?.url) return;

    const lastTry = recent.get(id);
    if (lastTry && Date.now() - lastTry < RECENT_KEEP_MS) return;
    recent.set(id, Date.now());

    (async () => {
      try {
        const buffer = await withTimeout(
          downloadMediaMessage(
            message,
            'buffer',
            {},
            {
              logger: quietLogger,
              reuploadRequest: typeof sock?.updateMediaMessage === 'function'
                ? sock.updateMediaMessage.bind(sock)
                : undefined
            }
          ),
          DOWNLOAD_TIMEOUT,
          'viewonce download'
        );
        if (buffer?.length) {
          await storeViewOnce(id, mediaType, media, buffer);
          console.log('[شوف-كاش] اتحفظت:', id, mediaType);
        }
      } catch {}
    })();
  } catch {}
}

function cacheStats() {
  let bytes = 0;
  for (const v of mem.values()) bytes += v?.buffer?.length || 0;
  return { count: mem.size, bytes, dir: CACHE_DIR };
}
// ───── الأمر ─────
const OWNER_ONLY = false;
const MAX_ITEM = 30 * 1024 * 1024;
const LISTENER_VER = 5;

function hasDownloadKeys(node) {
  return Boolean(node && typeof node === 'object' && (node.mediaKey || node.directPath || node.url));
}

function normalizeNode(node) {
  const copy = { ...node };
  for (const k of ['mediaKey', 'fileSha256', 'fileEncSha256']) {
    if (typeof copy[k] === 'string') {
      try { copy[k] = Buffer.from(copy[k], 'base64'); } catch {}
    }
  }
  return copy;
}

async function download(node, type) {
  const kind = type.replace('Message', '');
  const stream = await withTimeout(downloadContentFromMessage(normalizeNode(node), kind), 20000, 'dl');
  const chunks = [];
  let size = 0;
  for await (const c of stream) {
    size += c.length;
    if (size > MAX_ITEM) throw new Error('too big');
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}

function isOwner(m) {
  if (m.fromMe || m.key?.fromMe) return true;
  const num = String(m.sender || m.key?.participant || '').split('@')[0].split(':')[0].replace(/\D/g, '');
  return (global.owner || []).some(o => String(Array.isArray(o) ? o[0] : o).replace(/\D/g, '') === num);
}

function attachConn(conn) {
  if (!conn?.ev || conn.__shoofDiskVer === LISTENER_VER) return;
  try {
    if (conn.__shoofUpsert) conn.ev.off('messages.upsert', conn.__shoofUpsert);
    if (conn.__shoofUpdate) conn.ev.off('messages.update', conn.__shoofUpdate);

    const onUpsert = (up) => {
      for (const raw of up?.messages || []) captureIncoming(conn, raw);
    };
    const onUpdate = (updates) => {
      for (const u of updates || []) {
        if (u?.key && u?.update?.message) {
          captureIncoming(conn, { key: u.key, message: u.update.message });
        }
      }
    };

    conn.ev.on('messages.upsert', onUpsert);
    conn.ev.on('messages.update', onUpdate);
    conn.__shoofUpsert = onUpsert;
    conn.__shoofUpdate = onUpdate;
    conn.__shoofDiskVer = LISTENER_VER;
  } catch {}
}

export async function before(m, { conn }) {
  attachConn(conn || global.conn);
  try {
    captureIncoming(conn || global.conn, m);
    if (m.fakeObj?.message) captureIncoming(conn || global.conn, m.fakeObj);
  } catch {}
  return false;
}

const handler = async (m, { conn, args }) => {
  attachConn(conn);
  const react = (e) => conn.sendMessage(m.chat, { react: { text: e, key: m.key } }).catch(() => {});

  if (OWNER_ONLY && !isOwner(m)) return m.reply('❌ للمطور بس.');
  if (['حالة', 'status'].includes((args?.[0] || '').toLowerCase())) {
    const st = cacheStats();
    return m.reply(`📦 الكاش: ${st.count} رسالة (${(st.bytes / 1048576).toFixed(1)}MB)\n📁 ${st.dir}`);
  }

  const q = m.quoted;
  if (!q) return m.reply('↩️ رد على الرسالة واكتب .شوف');

  const qid = q.id || q.key?.id || q.fakeObj?.key?.id;
  const qmsg = q.fakeObj?.message || q.message || null;

  await react('⏳');
  try {
    let item = qid ? await loadViewOnce(qid) : null;

    if (!item && qmsg) {
      const un = unwrapMessage(qmsg);
      if (un.mediaType === 'text') {
        // النص العادي مش بنكرره، بس نص «مرة واحدة»
        if (isViewOnceMedia(un)) item = { mediaType: 'text', media: {}, buffer: null, text: un.text };
        if (item && qid) await storeViewOnce(qid, 'text', {}, null, un.text);
      } else if (un.media && hasDownloadKeys(un.media)) {
        try {
          const buffer = await download(un.media, un.mediaType);
          item = { mediaType: un.mediaType, media: un.media, buffer };
          if (qid) await storeViewOnce(qid, un.mediaType, un.media, buffer);
        } catch {}
      }
    }

    if (!item && qid && typeof conn.requestPlaceholderResend === 'function') {
      const ctx = m.msg?.contextInfo || {};
      const participant = ctx.participant || q.fakeObj?.key?.participant || q.sender;
      const key = {
        remoteJid: m.chat,
        id: qid,
        fromMe: Boolean(q.fromMe || q.key?.fromMe),
        ...(m.isGroup && participant ? { participant } : {})
      };
      try { await withTimeout(conn.requestPlaceholderResend(key), 5000, 'resend'); } catch {}
      item = await waitForViewOnce(qid, 8000);
    }

    if (!item?.buffer?.length && !item?.text) {
      await react('❌');
      return m.reply('❌ محتوى الرسالة موصلش للبوت (واتساب مبعتهوش أو متسجلش في الكاش).');
    }

    const caption = item.media?.caption || '';
    if (item.mediaType === 'text') {
      await conn.sendMessage(m.chat, { text: `📝 نص مرة واحدة:\n\n${item.text}` }, { quoted: m });
    } else if (item.mediaType === 'imageMessage') {
      await conn.sendMessage(m.chat, { image: item.buffer, caption }, { quoted: m });
    } else if (item.mediaType === 'videoMessage') {
      await conn.sendMessage(m.chat, { video: item.buffer, caption }, { quoted: m });
    } else {
      const ptt = Boolean(item.media?.ptt);
      await conn.sendMessage(m.chat, {
        audio: item.buffer,
        mimetype: item.media?.mimetype || (ptt ? 'audio/ogg; codecs=opus' : 'audio/mpeg'),
        ...(ptt ? { ptt: true } : {})
      }, { quoted: m });
    }
    await react('✅');
  } catch (e) {
    console.error('[شوف]', e?.message || e);
    await react('❌');
    m.reply('❌ حصل خطأ أثناء المعالجة.');
  }
};

handler.help = ['شوف', 'ع', 'افضح'];
handler.tags = ['tools'];
handler.command = /^(شوف|ع|افضح|vv|vo|viewonce|rvo|عرض|عرض_مرة_واحدة)$/i;

export default handler;