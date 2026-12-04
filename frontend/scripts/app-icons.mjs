/**
 * Ícone e tela de abertura do app nativo (iPhone e Android), a partir do desenho em vetor
 * do tema Neutro: halter branco sobre círculo laranja, fundo escuro.
 * Rodar de novo só se o desenho mudar: `node scripts/app-icons.mjs`
 */
import sharp from 'sharp'
import { writeFileSync } from 'node:fs'

const BG = '#141518'

/** Círculo laranja com o halter, num quadro 100×100 (sem fundo) */
const mark = `
  <defs><linearGradient id="o" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffa24f"/><stop offset="1" stop-color="#f26a1b"/></linearGradient></defs>
  <circle cx="50" cy="50" r="33" fill="url(#o)"/>
  <g transform="rotate(-35 50 50)" fill="#fff">
    <rect x="22" y="46.5" width="56" height="7" rx="3.5"/>
    <rect x="25" y="37" width="9" height="26" rx="4"/>
    <rect x="66" y="37" width="9" height="26" rx="4"/>
    <rect x="17.5" y="41" width="8" height="18" rx="3.5"/>
    <rect x="74.5" y="41" width="8" height="18" rx="3.5"/>
  </g>`

/** `scale`: quanto do quadro o desenho ocupa; `bg`: fundo ('none' = transparente); `round`: recorte redondo */
const svg = (scale, bg = BG, round = false) => {
  const pad = (100 - 100 * scale) / 2
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
    ${round ? '<clipPath id="c"><circle cx="50" cy="50" r="50"/></clipPath>' : ''}
    <g ${round ? 'clip-path="url(#c)"' : ''}>${bg === 'none' ? '' : `<rect width="100" height="100" fill="${bg}"/>`}
    <g transform="translate(${pad} ${pad}) scale(${scale})">${mark}</g></g></svg>`)
}

const png = (buf, w, h = w, out) => sharp(buf, { density: 600 }).resize(w, h).png().toFile(out)

/** Tela de abertura: fundo escuro e o desenho no centro */
async function splash(w, h, out) {
  const s = Math.round(Math.min(w, h) * 0.32)
  const icon = await sharp(svg(1, 'none'), { density: 600 }).resize(s, s).png().toBuffer()
  await sharp({ create: { width: w, height: h, channels: 3, background: BG } }).composite([{ input: icon, gravity: 'center' }]).png().toFile(out)
}

const ios = 'ios/App/App/Assets.xcassets'
const res = 'android/app/src/main/res'

// iPhone: 1024 sem transparência (o iOS arredonda os cantos)
await sharp(svg(1), { density: 600 }).resize(1024, 1024).flatten({ background: BG }).png().toFile(`${ios}/AppIcon.appiconset/AppIcon-512@2x.png`)
for (const f of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) await splash(2732, 2732, `${ios}/Splash.imageset/${f}`)

// Android: ícone adaptativo (desenho dentro da área segura de 66/108) e ícones antigos
const dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 }
for (const [d, k] of Object.entries(dens)) {
  await png(svg(0.62, 'none'), 108 * k, 108 * k, `${res}/mipmap-${d}/ic_launcher_foreground.png`)
  await png(svg(1), 48 * k, 48 * k, `${res}/mipmap-${d}/ic_launcher.png`)
  await png(svg(1, BG, true), 48 * k, 48 * k, `${res}/mipmap-${d}/ic_launcher_round.png`)
}
for (const [d, [w, h]] of Object.entries({ mdpi: [320, 480], hdpi: [480, 800], xhdpi: [720, 1280], xxhdpi: [960, 1600], xxxhdpi: [1280, 1920] })) {
  await splash(w, h, `${res}/drawable-port-${d}/splash.png`)
  await splash(h, w, `${res}/drawable-land-${d}/splash.png`)
}
await splash(480, 320, `${res}/drawable/splash.png`)
writeFileSync(`${res}/values/ic_launcher_background.xml`, `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${BG}</color>\n</resources>\n`)
console.log('ícones e telas de abertura gerados')
