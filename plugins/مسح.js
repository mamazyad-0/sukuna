const OWNER_IDS = ['201500017852', '93502276903089'] // رقمك + الـ LID

const dig = j => String(j || '').split('@')[0].split(':')[0].replace(/\D/g, '')

let handler = async (m, { conn, isBotAdmin }) => {
  if (!OWNER_IDS.includes(dig(m.sender))) {
    return m.reply('❌ الأمر ده للمطور الأساسي بس.')
  }
  if (!m.quoted) {
    return m.reply('*❮ ❗┇يجب ان تضع ريبلاي للرسالة الذي تريد حذفها❯*')
  }

  const ctx = m.message?.extendedTextMessage?.contextInfo || m.msg?.contextInfo || {}
  const id = ctx.stanzaId || m.quoted.id
  const participant = ctx.participant || m.quoted.sender
  const botIds = [conn.user?.jid, conn.user?.id, conn.user?.lid].filter(Boolean).map(dig)
  const isBotMsg = Boolean(m.quoted.fromMe) || botIds.includes(dig(participant))

  if (!isBotMsg && !m.isGroup) return m.reply('❌ في الخاص أقدر أمسح رسايل البوت بس.')
  if (!isBotMsg && !isBotAdmin) return m.reply('❌ لازم البوت يكون أدمن عشان يمسح رسايل غيره.')

  try {
    await conn.sendMessage(m.chat, {
      delete: {
        remoteJid: m.chat,
        fromMe: isBotMsg,
        id,
        ...(m.isGroup ? { participant } : {})
      }
    })
  } catch (e) {
    console.error('[حذف]', e.message)
    await m.reply('❌ مقدرتش أمسح الرسالة: ' + e.message)
  }
}

handler.help = ['حذف']
handler.tags = ['owner']
handler.command = /^(حذف|مسح|دلت|دليت)$/i

export default handler