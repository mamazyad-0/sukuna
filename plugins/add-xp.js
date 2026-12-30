// plugins/add-xp.js
// أمر إضافة XP لشخص معين (للمالك فقط)

const OWNERS = [
  '201016855501@s.whatsapp.net',
  '201500017852@s.whatsapp.net',
  '108491427594243@lid', // الـ LID بتاعك
  '108491427594243',
]

function isOwner(m) {
  const sender = String(m.sender || m.key?.participant || '').split(':')[0]
  const id = sender.split('@')[0]
  return OWNERS.includes(sender) || OWNERS.includes(id)
}

let handler = async (m, { conn, text, usedPrefix, command }) => {
  if (!isOwner(m)) {
    return m.reply('❌ *للأسف، هذا الأمر للمالك فقط.*')
  }

  if (!text) {
    return m.reply(
      `📌 *طريقة الاستخدام:*\n\n` +
      `${usedPrefix}${command} <الكمية> <@منشن>\n\n` +
      `📌 *مثال:*\n` +
      `${usedPrefix}${command} 5000 @مهاب`
    )
  }

  let parts = text.trim().split(/\s+/)
  let amount = parseInt(parts[0])

  if (isNaN(amount) || amount <= 0) {
    return m.reply('❌ *ادخل كمية صحيحة (رقم أكبر من 0)*')
  }

  let who = null
  if (m.mentionedJid && m.mentionedJid.length > 0) {
    who = m.mentionedJid[0]
  } else if (m.quoted) {
    who = m.quoted.sender
  } else {
    who = m.sender
  }

  if (!global.db.data.users[who]) {
    global.db.data.users[who] = { exp: 0, lastrob: 0 }
  }

  global.db.data.users[who].exp = (global.db.data.users[who].exp || 0) + amount

  let name = await conn.getName(who) || who.split('@')[0]

  await m.react('✅')
  await m.reply(
    `✅ *تمت الإضافة بنجاح!*\n\n` +
    `👤 *المستخدم:* ${name}\n` +
    `➕ *تم إضافة:* ${amount} XP\n` +
    `📊 *إجمالي XP:* ${global.db.data.users[who].exp.toLocaleString()}`
  )
}

handler.help = ['اضف <الكمية> <@منشن>']
handler.tags = ['owner']
handler.command = /^(اضف|addxp|xp\+)$/i

export default handler