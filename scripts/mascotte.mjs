// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
//
// Conversion des poses d'Iris, la mascotte : PNG d'origine -> WebP.
// Voir docs/mascotte.md.
//
//   node scripts/mascotte.mjs
//
// Lit public/mascotte/*.png, découpe le fond transparent autour du personnage,
// ramène l'image à 720 px de haut (même taille de personnage d'une pose à
// l'autre) et écrit public/mascotte/<pose>.webp. Affiche la largeur obtenue,
// à reporter dans IMAGES (app/app/_components/Mascotte.tsx) pour une nouvelle pose.
// Utilise sharp, installé avec Next.

import sharp from 'sharp'
import fs from 'node:fs'
import path from 'node:path'

const DOSSIER = path.join(import.meta.dirname, '..', 'public', 'mascotte')
const HAUTEUR = 720

// Noms des fichiers livrés -> nom de la pose. Un fichier absent de la liste
// prend un nom tiré du sien (« Mascotte IRIS Célébration.png » -> celebration).
const POSES = {
  'Mascotte IRIS Accueil.png': 'accueil',
  'Mascotte IRIS Explique.png': 'explique',
  'Mascotte IRIS lecture donnees.png': 'tablette',
  'Mascotte IRIS réflexion.png': 'reflexion',
  'Mascotte IRIS App.png': 'telephone',
}

const nomDePose = fichier => POSES[fichier] ?? fichier
  .replace(/\.png$/i, '').replace(/^mascotte\s+iris\s+/i, '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

const sources = fs.readdirSync(DOSSIER).filter(f => /\.png$/i.test(f))
if (!sources.length) console.log('Aucun PNG dans', DOSSIER)

for (const fichier of sources) {
  const pose = nomDePose(fichier)
  const decoupe = await sharp(path.join(DOSSIER, fichier)).trim({ threshold: 1 }).toBuffer({ resolveWithObject: true })
  const sortie = path.join(DOSSIER, `${pose}.webp`)
  const info = await sharp(decoupe.data)
    .resize({ height: HAUTEUR, withoutEnlargement: true })
    .webp({ quality: 82, alphaQuality: 90, effort: 6 })
    .toFile(sortie)
  console.log(`${pose}.webp : ${info.width} x ${info.height}, ${Math.round(fs.statSync(sortie).size / 1024)} Ko (depuis « ${fichier} »)`)
}
