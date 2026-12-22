// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
//
// Conversion des illustrations du Question Engine : PNG d'origine -> WebP.
// Méthode et raisons : docs/question-engine-illustrations.md (« Égalité entre cartes »).
//
//   node scripts/question-engine-illustrations.mjs [nom ...]
//
// Lit public/question-engine/<source>.png (G1.png à G16.png pour les types, le nom
// du fichier pour les variantes d'ambiance), écrit public/question-engine/<nom>.webp.
// Sans argument, convertit tout ; sinon seulement les noms donnés (ex. : soiree-calme).
// Utilise sharp, installé avec Next.

import sharp from 'sharp'
import fs from 'node:fs'
import path from 'node:path'

const DOSSIER = path.join(import.meta.dirname, '..', 'public', 'question-engine')
const TYPES = ['restaurant', 'escape-game', 'randonnee', 'cinema', 'soiree', 'musee', 'sport', 'karaoke',
  'detente', 'jeux', 'visite', 'spectacle', 'atelier', 'gastronomie', 'pique-nique', 'shopping']
const VARIANTES = ['restaurant-calme', 'restaurant-anime', 'soiree-calme', 'soiree-ambiance', 'soiree-festive']
const SOURCES = [...TYPES.map((nom, i) => [`G${i + 1}.png`, nom]), ...VARIANTES.map(nom => [`${nom}.png`, nom])]

// Types : luminosité rapprochée de moitié de 44. Variantes : toutes à 32, car
// comparées entre elles dans les paires d'ambiance.
const CIBLE_TYPES = 44
const CIBLE_VARIANTES = 32
// Bande centrale mesurée : ce qu'une moitié d'écran montre d'une image 1024 x 1536.
const BANDE = { left: 341, top: 140, width: 342, height: 884 }
const LARGEUR = 1024, HAUTEUR = 1536

const LINEAIRE = new Float64Array(256).map((_, c) => {
  const v = c / 255
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
})
const encoder = v => {
  const s = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055
  return Math.round(Math.max(0, Math.min(1, s)) * 255)
}
const clarte = y => 116 * (y > 216 / 24389 ? Math.cbrt(y) : (24389 / 27) * y / 116 + 16 / 116) - 16

/** Clarté perçue (L*, 0 à 100) de la luminance moyenne de la bande centrale. */
function clarteBande(pixels) {
  let somme = 0, n = 0
  for (let y = BANDE.top; y < BANDE.top + BANDE.height; y++) {
    for (let x = BANDE.left; x < BANDE.left + BANDE.width; x++) {
      const i = (y * LARGEUR + x) * 3
      somme += 0.2126 * LINEAIRE[pixels[i]] + 0.7152 * LINEAIRE[pixels[i + 1]] + 0.0722 * LINEAIRE[pixels[i + 2]]
      n++
    }
  }
  return clarte(somme / n)
}

/** Exposition en lumière linéaire : teinte et noirs gardés ; un pixel qui déborde garde ses proportions. */
function exposer(pixels, facteur) {
  const sortie = Buffer.alloc(pixels.length)
  for (let i = 0; i < pixels.length; i += 3) {
    let r = LINEAIRE[pixels[i]] * facteur, v = LINEAIRE[pixels[i + 1]] * facteur, b = LINEAIRE[pixels[i + 2]] * facteur
    const max = Math.max(r, v, b)
    if (max > 1) { r /= max; v /= max; b /= max }
    sortie[i] = encoder(r); sortie[i + 1] = encoder(v); sortie[i + 2] = encoder(b)
  }
  return sortie
}

const demandes = new Set(process.argv.slice(2))
const inconnus = [...demandes].filter(n => !SOURCES.some(([, nom]) => nom === n))
if (inconnus.length) {
  console.error(`Noms inconnus : ${inconnus.join(', ')}`)
  process.exit(1)
}

for (const [fichier, nom] of SOURCES) {
  if (demandes.size && !demandes.has(nom)) continue
  const source = path.join(DOSSIER, fichier)
  if (!fs.existsSync(source)) { console.warn(`${fichier} absent, ${nom} ignoré`); continue }
  const { data: pixels, info } = await sharp(source).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  if (info.width !== LARGEUR || info.height !== HAUTEUR) {
    console.warn(`${fichier} : ${info.width} x ${info.height} au lieu de ${LARGEUR} x ${HAUTEUR}, ignoré`)
    continue
  }
  const avant = clarteBande(pixels)
  const cible = VARIANTES.includes(nom) ? CIBLE_VARIANTES : avant + (CIBLE_TYPES - avant) / 2
  // Recherche du facteur par dichotomie (la clarté croît avec le facteur).
  let bas = 0.3, haut = 4
  for (let i = 0; i < 24; i++) {
    const milieu = (bas + haut) / 2
    if (clarteBande(exposer(pixels, milieu)) < cible) bas = milieu; else haut = milieu
  }
  const facteur = (bas + haut) / 2
  const destination = path.join(DOSSIER, `${nom}.webp`)
  await sharp(exposer(pixels, facteur), { raw: { width: LARGEUR, height: HAUTEUR, channels: 3 } })
    .webp({ quality: 80 })
    .toFile(destination)
  const ko = Math.round(fs.statSync(destination).size / 1024)
  console.log(`${nom.padEnd(17)} clarté ${avant.toFixed(0).padStart(2)} -> ${cible.toFixed(0).padStart(2)}  facteur ${facteur.toFixed(2)}  ${ko} Ko`)
}
