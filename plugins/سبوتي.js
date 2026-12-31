// .سبوتي <اسم أغنية أو لينك سبوتيفاي>
// البحث في يوتيوب والتحميل عن طريق cnv.cx (نفس طريقة أمر يوتيوب)
import axios from 'axios';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36';
const HEADERS = {
  'User-Agent': UA,
  'Origin': 'https://iframe.y2meta-uk.com',
  'Referer': 'https://iframe.y2meta-uk.com/'
};
const MAX_SIZE = 50 * 1024 * 1024;
const sleep = ms => new Promise(r => setTimeout(r, ms));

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

// أول فيديو مدته أقل من 15 دقيقة
async function searchYouTube(query) {
  const { data: html } = await axios.get('https://www.youtube.com/results', {
    params: { search_query: query },
    headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9', 'Cookie': 'SOCS=CAI' },
    timeout: 20000
  });
  const match = String(html).match(/var ytInitialData = ({.+?});<\/script>/);
  if (!match) throw new Error('مقدرتش أقرا نتائج البحث');

  const sections = JSON.parse(match[1]).contents?.twoColumnSearchResultsRenderer?.primaryContents
    ?.sectionListRenderer?.contents || [];
  for (const section of sections) {
    for (const item of section.itemSectionRenderer?.contents || []) {
      const v = item.videoRenderer;
      const duration = v?.lengthText?.simpleText;
      if (!duration) continue; // بث مباشر أو مش فيديو
      const seconds = duration.split(':').reduce((t, n) => t * 60 + Number(n), 0);
      if (seconds > 900) continue;
      return {
        id: v.videoId,
        title: v.title?.runs?.[0]?.text || 'Unknown',
        author: v.ownerText?.runs?.[0]?.text || '—',
        duration
      };
    }
  }
  throw new Error('لم يتم العثور على نتائج');
}

async function convertOnce(videoId) {
  const { data: keyData } = await axios.get(`https://cnv.cx/v2/sanity/key?id=${videoId}`, { headers: HEADERS, timeout: 20000 });
  if (!keyData?.key) throw new Error('فشل جلب المفتاح');
  await sleep(1500);

  const params = new URLSearchParams({
    link: `https://youtu.be/${videoId}`,
    format: 'mp3',
    audioBitrate: '128',
    videoQuality: '720',
    filenameStyle: 'pretty',
    vCodec: 'h264'
  });
  const r = await axios.post('https://cnv.cx/v2/converter', params.toString(), {
    headers: { ...HEADERS, 'Content-Type': 'application/x-www-form-urlencoded', accept: '*/*', key: keyData.key },
    timeout: 300000,
    validateStatus: () => true
  });
  if (r.status === 200 && r.data?.url) return r.data.url;
  throw new Error(r.data?.errorMsg || 'فشل التحويل: ' + r.status);
}

// 3 محاولات للتحويل والتحميل
async function download(videoId) {
  let lastError;
  for (let i = 0; i < 3; i++) {
    try {
      const url = await convertOnce(videoId);
      const res = await axios.get(url, {
        responseType: 'arraybuffer',
        headers: { 'User-Agent': UA, 'Referer': 'https://cnv.cx/', 'Origin': 'https://cnv.cx' },
        timeout: 120000,
        maxContentLength: MAX_SIZE
      });
      if (res.data.byteLength < 10000) throw new Error('الملف فاضي');
      return Buffer.from(res.data);
    } catch (e) {
      lastError = e;
      console.error(`[سبوتي] محاولة ${i + 1}:`, e.message);
      await sleep(3000);
    }
  }
  throw lastError;
}

const handler = async (m, { conn, text }) => {
  const input = text?.trim();
  if (!input) {
    return send(conn, m, sukunaStyle('🎵 𝑺 𝑷 𝑶 𝑻 𝑰 𝑭 𝒀', [
      'أرسل رابط أو اسم أغنية',
      'مثال: .سبوتي اسم الأغنية'
    ]));
  }

  try {
    await send(conn, m, '⏳ جاري البحث والتحميل...');
    const track = await searchYouTube(await toQuery(input));
    const audio = await download(track.id);

    await send(conn, m, sukunaStyle('🎵 𝑻 𝑹 𝑨 𝑪 𝑲', [
      `🎶 ${track.title}`,
      `👤 ${track.author}`,
      `⏱️ ${track.duration}`
    ]));

    await conn.sendMessage(m.chat, {
      audio,
      mimetype: 'audio/mpeg',
      fileName: `${track.title.replace(/[\\/]/g, ' ')}.mp3`,
      ptt: false
    });
  } catch (e) {
    console.error('[سبوتي]', e.message);
    await send(conn, m, sukunaStyle('❌ 𝑬 𝑹 𝑹 𝑶 𝑹', [e.message]));
  }
};

handler.help = ['سبوتي'];
handler.tags = ['downloader'];
handler.command = /^سبوتي$/i;

export default handler;