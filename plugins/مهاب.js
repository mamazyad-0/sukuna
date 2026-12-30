const OWNER_IDS = ['201500017852', '93502276903089'] // رقمك + الـ LID

const handler = async (m, { conn }) => {}

handler.before = async function(m) {
  try {
    const text = (m.text || m.body || m.msg?.text || '').trim()
    if (!text) return false

    const lower = text.toLowerCase()
    const sender = String(m.sender || '').split('@')[0].split(':')[0]

    if (lower.includes('مهاب')) {
      await this.sendMessage(m.chat, {
        text: `عايز ايه من جوزي 😤💍`
      }, { quoted: m })
      return false
    }

    if (lower.includes('مراتي') && OWNER_IDS.includes(sender)) {
      await this.sendMessage(m.chat, {
        text: `نعم يجوزي 😍👰`
      }, { quoted: m })
      return false
    }
  } catch(e) {
    console.error('[مهاب]', e.message)
  }
  return false
}

handler.command = /^(مهاب_dummy_لايوجد)$/i

export default handler