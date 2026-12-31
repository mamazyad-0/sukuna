// plugins/حذف.js
// .حذف — للمطور بس، يحذف أي رسالة بالرد عليها

const OWNER_IDS = [
  '201500017852',
  '201016855501',
  '93502276903089', // LID بتاعك (الصحيح)
]

const dig = j => String(j || '').split('@')[0].split(':')[0].replace(/\D/g, '')
const isOwner = m => {
  const k = m.key || {}
  const cands = [m.sender, k.participant, k.participantAlt, k.participantPn].filter(Boolean)
  return cands.some(j => OWNER_IDS.includes(dig(j)))
}

let handler = async (m, { conn }) => {
  if (!isOwner(m)) return m.reply('❌ للمطور بس.')

  if (!m.quoted) return m.reply('❮ ❗┇رد على الرسالة اللي عايز تحذفها❯')

  try {
    const ctx = m.message?.extendedTextMessage?.contextInfo
    if (ctx?.stanzaId) {
      return conn.sendMessage(m.chat, {
        delete: {
          remoteJid: m.chat,
          fromMe: false,
          id: ctx.stanzaId,
          participant: ctx.participant
        }
      })
    }
    return conn.sendMessage(m.chat, { delete: m.quoted.vM.key })
  } catch (e) {
    try {
      return conn.sendMessage(m.chat, { delete: m.quoted.vM.key })
    } catch {
      return m.reply('❌ مقدرتش أحذف الرسالة.')
    }
  }
}

handler.help = ['حذف']
handler.tags = ['group']
handler.command = /^(حذف|امسح|مسح|دلت|دليت|del|delete)$/i
handler.group = true
handler.admin = true
handler.botAdmin = true

export default handler