// .سبوتي <اسم أغنية أو لينك سبوتيفاي> — البحث والتحميل بـ yt-dlp
import { execFile } from 'child_process';
import { promisify } from 'util';
import fs from 'fs';
import os from 'os';
import path from 'path';
import axios from 'axios';

const run = promisify(execFile);
const YTDLP = process.env.YTDLP_PATH || 'yt-dlp';
const SOURCES = ['ytsearch1:', 'scsearch1:']; // يوتيوب، ولو فشل ساوند كلاود

const SYSTEM_NAME = '◜⏤͟͟͞͞ 𝙈𝙤𝙝𝙖𝙗 ✦ 𝙎𝙋𝙊𝙏𝙄𝙁𝙔 ✦ 𝘿𝙊𝙒𝙉𝙇𝙊𝘼𝘿 ˖࣪⃟⛩️ ◞';

function sukunaStyle(title, lines = []) {
  const top = `╔════ ≪ ━ ─ ❪ ⛩️ ${title} ⛩️ ❫ ─ ━ ≫ ════╗\n║ ✧ ━━━━━ ❪ 𝐒 𝐔 𝐊 𝐔 𝐍 𝐀 ⚡ 𝐁 𝐎 𝐓 ❫ ━━━━━ ✧ ║\n╚════ ≪ ━ ─ ❪ 🔪 𝐌 𝐨 𝐡 𝐚 𝐛 🔪 ❫ ─ ━ ≫ ════╝\n⋮\n`;
  const mid = lines.map(l => `╟「 🎵 」↬ ${l}`).join('\n');
  const bot = `\n⋮\n╰─── ≪ ━ ─ ❪ ⛩️ ❪ 🔪 ❫ ⛩️ ❫ ─ ━ ≫ ───╯\n${SYSTEM_NAME}`;
  return top + mid + bot;
}

const send = (conn, m, text) => conn.sendMessage(m.chat, { text });

// لينك سبوتيفاي → اسم الأغنية
async function toQuery(input) {
  if (!/open\.spotify\.com\/.*track\//i.test(input)) return input;
  const url = input.match(/https?:\/\/\S+/)?.[0].split('?')[0];
  const { data } = await axios.get('https://open.spotify.com/oembed', { params: { url }, timeout: 15000 });
  if (!data?.title) throw new Error('مقدرتش أقرا اسم الأغنية من اللينك، ابعت الاسم');
  return data.title;
}

async function download(query, dir) {
  let lastError = 'لم يتم العثور على نتائج';
  for (const source of SOURCES) {
    try {
      const { stdout } = await run(YTDLP, [
        '--no-playlist', '--no-warnings',
        '-x', '--audio-format', 'mp3', '--audio-quality', '5',
        '--max-filesize', '40M',
        '--match-filter', 'duration < 900',
        '-o', path.join(dir, '%(id)s.%(ext)s'),
        '--no-simulate',
        '--print', 'after_move:%(.{filepath,title,uploader,duration_string})j',
        source + query
      ], { timeout: 180000, maxBuffer: 4 * 1024 * 1024 });

      const line = stdout.trim().split('\n').pop();
      if (line) return JSON.parse(line);
    } catch (e) {
      if (e.code === 'ENOENT') throw new Error('yt-dlp مش متسطب على السيرفر');
      lastError = String(e.stderr || e.message).trim().split('\n').pop().slice(0, 250);
      console.error('[سبوتي]', source, lastError);
    }
  }
  throw new Error(lastError);
}

const handler = async (m, { conn, text }) => {
  const input = text?.trim();
  if (!input) {
    return send(conn, m, sukunaStyle('🎵 𝑺 𝑷 𝑶 𝑻 𝑰 𝑭 𝒀', [
      'أرسل رابط أو اسم أغنية',
      'مثال: .سبوتي اسم الأغنية'
    ]));
  }

  let dir;
  try {
    await send(conn, m, '⏳ جاري البحث والتحميل...');
    dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'spoti-'));
    const track = await download(await toQuery(input), dir);

    await send(conn, m, sukunaStyle('🎵 𝑻 𝑹 𝑨 𝑪 𝑲', [
      `🎶 ${track.title}`,
      `👤 ${track.uploader || '—'}`,
      `⏱️ ${track.duration_string || '—'}`
    ]));

    await conn.sendMessage(m.chat, {
      audio: await fs.promises.readFile(track.filepath),
      mimetype: 'audio/mpeg',
      fileName: `${String(track.title).replace(/[\\/]/g, ' ')}.mp3`,
      ptt: false
    });
  } catch (e) {
    console.error('[سبوتي]', e.message);
    await send(conn, m, sukunaStyle('❌ 𝑬 𝑹 𝑹 𝑶 𝑹', [e.message]));
  } finally {
    if (dir) await fs.promises.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
};

handler.help = ['سبوتي'];
handler.tags = ['downloader'];
handler.command = /^سبوتي$/i;

export default handler;