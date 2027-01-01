// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
//
// Icônes de l'appli et logo de l'écran de démarrage.
//
//   node scripts/icones-appli.mjs
//
// 1. Nettoie en place les icônes de public/app/ : le logo est une aquarelle
//    scannée, dont le fond porte des grains gris (texture du papier, ligne de
//    points sous le cercle). Les pixels presque blancs et peu colorés sont
//    ramenés au blanc pur, progressivement pour garder des bords doux ; hors
//    du cercle du logo, tout devient blanc. Sans effet sur une icône déjà
//    nettoyée.
// 2. Écrit app/app/_components/demarrage-logo.css : le logo, recadré sur son
//    cercle, en WebP dans une variable CSS. L'image voyage ainsi avec la
//    feuille de style, chargée avant le premier affichage : l'écran de
//    démarrage montre le logo tout de suite, sans attendre un second fichier.

import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

const DOSSIER = 'public/app'
const ICONES = ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png']
const SORTIE_CSS = 'app/app/_components/demarrage-logo.css'
/** Côté du logo de démarrage en pixels : deux fois sa taille affichée. */
const COTE_DEMARRAGE = 320

const saturation = (d, i) => Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2])

/** Cercle du logo : boîte des pixels nettement colorés. */
function cercle(data, largeur, hauteur) {
  let x0 = largeur, x1 = 0, y0 = hauteur, y1 = 0
  for (let y = 0; y < hauteur; y++) for (let x = 0; x < largeur; x++) {
    if (saturation(data, (y * largeur + x) * 3) > 80) {
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
    }
  }
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, rayon: Math.max(x1 - x0, y1 - y0) / 2 }
}

const lisse = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }

async function nettoyer(fichier) {
  const { data, info } = await sharp(fichier).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const { width: L, height: H } = info
  const { cx, cy, rayon } = cercle(data, L, H)
  const marge = rayon + Math.max(2, L / 128)
  let modifies = 0
  for (let y = 0; y < H; y++) for (let x = 0; x < L; x++) {
    const i = (y * L + x) * 3
    const avant = data[i] + data[i + 1] + data[i + 2]
    if (Math.hypot(x - cx, y - cy) > marge) {
      data[i] = data[i + 1] = data[i + 2] = 255
    } else if (saturation(data, i) <= 40) {
      const t = lisse(205, 240, Math.min(data[i], data[i + 1], data[i + 2]))
      for (let k = 0; k < 3; k++) data[i + k] = Math.round(data[i + k] + (255 - data[i + k]) * t)
    }
    if (data[i] + data[i + 1] + data[i + 2] !== avant) modifies++
  }
  const image = sharp(data, { raw: { width: L, height: H, channels: 3 } })
  await image.png({ compressionLevel: 9 }).toFile(fichier + '.tmp')
  fs.renameSync(fichier + '.tmp', fichier)
  console.log(`${path.basename(fichier)} : ${modifies} pixels ramenés vers le blanc, ${Math.round(fs.statSync(fichier).size / 1024)} Ko`)
  return { cx, cy, rayon }
}

for (const f of ICONES) await nettoyer(path.join(DOSSIER, f))

// Logo de démarrage, recadré sur le cercle de l'icône 512 (marge de 3 %).
const source = path.join(DOSSIER, 'icon-512.png')
const { data, info } = await sharp(source).removeAlpha().raw().toBuffer({ resolveWithObject: true })
const { cx, cy, rayon } = cercle(data, info.width, info.height)
const demi = Math.round(rayon * 1.03)
const zone = { left: Math.round(cx - demi), top: Math.round(cy - demi), width: demi * 2, height: demi * 2 }
const webp = await sharp(source).extract(zone).resize(COTE_DEMARRAGE, COTE_DEMARRAGE).webp({ quality: 82, effort: 6 }).toBuffer()

// Pupille, dans le repère du recadrage : pixels très sombres et peu colorés.
let px = 0, py = 0, n = 0
for (let y = zone.top; y < zone.top + zone.height; y++) for (let x = zone.left; x < zone.left + zone.width; x++) {
  const i = (y * info.width + x) * 3
  if (Math.max(data[i], data[i + 1], data[i + 2]) < 70) { px += x; py += y; n++ }
}
const pourcent = v => `${(v * 100).toFixed(2)}%`
const pupilleX = (px / n - zone.left) / zone.width
const pupilleY = (py / n - zone.top) / zone.height

fs.writeFileSync(SORTIE_CSS, `/* Généré par scripts/icones-appli.mjs : ne pas modifier à la main. */
/* Logo de l'écran de démarrage (WebP ${COTE_DEMARRAGE} px, ${Math.round(webp.length / 1024 * 10) / 10} Ko) et position de sa pupille. */
.iris-demarrage {
  --iris-demarrage-image: url("data:image/webp;base64,${webp.toString('base64')}");
  --iris-demarrage-pupille: ${pourcent(pupilleX)} ${pourcent(pupilleY)};
}
`)
console.log(`${SORTIE_CSS} : logo ${COTE_DEMARRAGE} px, ${(webp.length / 1024).toFixed(1)} Ko, pupille à ${pourcent(pupilleX)} ${pourcent(pupilleY)}`)

// Silhouette blanche des notifications : Android n'en garde que la forme
// (transparence), dans la barre d'état. Une icône pleine y ferait un carré blanc.
await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" fill="none" stroke="#fff">
  <circle cx="48" cy="48" r="37" stroke-width="10"/>
  <circle cx="48" cy="48" r="15" fill="#fff" stroke="none"/>
</svg>`)).png({ compressionLevel: 9 }).toFile(path.join(DOSSIER, 'badge-96.png'))
