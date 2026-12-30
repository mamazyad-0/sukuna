const handler = async (m, { conn }) => {
  const k = m.key || {};
  const info = {
    sender: m.sender,
    participant: k.participant,
    participantAlt: k.participantAlt,
    participantPn: k.participantPn,
    remoteJid: k.remoteJid,
    remoteJidAlt: k.remoteJidAlt
  };
  await conn.sendMessage(m.chat, { text: JSON.stringify(info, null, 2) }, { quoted: m });
};

handler.help = ['ايدي'];
handler.tags = ['info'];
handler.command = ['ايدي'];

export default handler;