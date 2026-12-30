// plugins/getlid.js — أمر مؤقت لمعرفة الـ lid

const OWNERS = [
  '201016855501',
  '201500017852',
  '108491427594243', // الـ LID بتاعك
]

function isOwner(m) {
  const raw = String(m.sender || m.key?.participant || '').split(':')[0]
  const num = raw.split('@')[0].replace(/\D/g, '')
  return OWNERS.some(o => num === o.replace(/\D/g, ''))
}

const handler = async (m, { conn, text }) => {
  if (!isOwner(m)) return

  if (!m.isGroup) return m.reply('استخدم في جروب!')

  const metadata = await conn.groupMetadata(m.chat)

  if (text) {
    const search = text.replace(/\D/g, '').slice(-9)
    const found = metadata.participants.filter(p => {
      const num = p.id.replace(/@.+/, '').replace(/\D/g, '').slice(-9)
      return num === search
    })
    if (found.length) {
      return m.reply(`✅ الـ JID:\n${found.map(p => p.id).join('\n')}`)
    }
    return m.reply(`❌ مش لاقيه\n\nعدد المشاركين: ${metadata.participants.length}\nأول 5 منهم:\n${metadata.participants.slice(0,5).map(p=>p.id).join('\n')}`)
  }

  const list = metadata.participants.map(p => p.id).join('\n')
  await conn.sendMessage(m.chat, { text: `المشاركين:\n${list}` }, { quoted: m })
}

handler.command = /^getlid$/i
handler.group = true

export default handler