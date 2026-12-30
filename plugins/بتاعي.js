// plugins/بتاعي.js
import { randomInt } from 'crypto'

const TARGET = '201128253481'
const TARGET_LIDS = ['108491427594243']
const OWNER_IDS = ['201500017852', '93502276903089']

const REPLIES = [
    'مالو يدادي😭🌚',
    'اجي ادلكهولك👽💗',
    'بتكسف يدادي🎀💓',
    'مين دي اللي وقفتلك بتاعك يدادي😡🥺',
    'ثواني هندهلك كاروس او اجيلك انا؟🥺🥹',
    'طوله 30 سنتي🙂‍↕️😌',
    'ارحم نفسك يدادي🍭',
    'دادييي😡',
    'يا دادي ريّح نفسك شوية😭🍼',
    'لا لا لا يدادي هدّي اللعب🙂😳',
    'بس يدادي هتفضحنا قدام الناس🙈💗',
    'ايدك يدادي بعيد عن الموضوع دا🥺🎀',
    'يا بخت اللي هتاخدك يدادي😍🌚',
    'استحمل يدادي لسه بدري🫣💓',
    'ايه الكبر دا يدادي👀🔥',
    'يدادي انت اتجننت؟😂🌚',
    'هجبلك تلج يدادي🧊😭',
    'دادي شكله محتاج دش بارد🚿😌',
    'قول ماشاء الله يدادي🧿😏',
    'يا ويلي منك يدادي🥴💞',
]

const IMAGES = [
    'https://files.catbox.moe/do5dm0.jpg',
    'https://files.catbox.moe/9bd307.jpg',
    'https://files.catbox.moe/f03lxq.jpg',
    'https://files.catbox.moe/vm06nt.jpg',
    'https://files.catbox.moe/z8jriv.jpg',
    'https://files.catbox.moe/ke8ua2.jpg',
    'https://files.catbox.moe/3m1xh4.jpg',
    'https://files.catbox.moe/si8qms.jpg',
    'https://files.catbox.moe/h06h4c.jpg',
    'https://files.catbox.moe/iqhmg2.jpg',
    'https://files.catbox.moe/rsy2hu.jpg',
    'https://files.catbox.moe/3srnrf.jpg',
    'https://files.catbox.moe/iyg3wu.jpg',
    'https://files.catbox.moe/9lmaje.jpg',
    'https://files.catbox.moe/57r4am.jpg',
    'https://files.catbox.moe/vr636w.jpg',
    'https://files.catbox.moe/vl27dc.jpg',
    'https://files.catbox.moe/g0kqgc.jpg',
    'https://files.catbox.moe/fxo6sx.jpg',
    'https://files.catbox.moe/9d3jnt.jpg',
]

const rand = arr => arr[randomInt(arr.length)]

function isOwner(m) {
    const sender = String(m.sender || m.key?.participant || '').split('@')[0].split(':')[0]
    return OWNER_IDS.includes(sender)
}

function mentionsTarget(m) {
    const raw = m.mentionedJid || []
    for (const j of raw) {
        const id = String(j).split('@')[0].split(':')[0]
        if (TARGET_LIDS.includes(id) || id === TARGET) return true
    }
    return false
}

let handler = m => m

handler.before = async function (m) {
    try {
        if (m.key?.fromMe) return false
        if (!isOwner(m)) return false

        const text = (m.text || '').trim()
        const trigger = text === 'بتاعي' || mentionsTarget(m)
        if (!trigger) return false

        const caption = rand(REPLIES)
        try {
            await this.sendMessage(m.chat, { image: { url: rand(IMAGES) }, caption }, { quoted: m })
        } catch (e) {
            console.error('[بتاعي] الصورة فشلت:', e.message)
            await this.sendMessage(m.chat, { text: caption }, { quoted: m })
        }
    } catch (e) {
        console.error('[بتاعي]', e.message)
    }
    return false
}

export default handler