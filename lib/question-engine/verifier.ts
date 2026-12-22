// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import { TYPES_ACTIVITE_PAR_DEFAUT } from '@/app/app/_lib/profil'
import { BANDES_CARTE, QUESTIONS, TYPES, VALEURS_CARTE, VALEURS_NEUTRES, VARIANTES_AMBIANCE } from './banque'
import type { Critere, Question, QuestionPaire, Situation } from './types'

/**
 * Vérifie que la banque respecte ses propres règles (voir banque.ts).
 * Renvoie la liste des problèmes ; vide si tout va bien.
 */
export function verifierBanque(questions: Question[] = QUESTIONS): string[] {
  const problemes: string[] = []
  const signaler = (id: string, texte: string) => problemes.push(`${id} : ${texte}`)

  // Types : exactement les seize types racine du profil.
  const clesProfil = TYPES_ACTIVITE_PAR_DEFAUT.map(t => t.cle).sort()
  const clesBanque = TYPES.map(t => t.cle).sort()
  if (JSON.stringify(clesProfil) !== JSON.stringify(clesBanque)) {
    signaler('TYPES', `ne correspondent pas aux types du profil (${clesBanque.join(', ')})`)
  }
  const fichiers = [...TYPES.map(t => t.illustration.fichier), ...VARIANTES_AMBIANCE.map(v => v.fichier)]
  for (const f of fichiers.filter((f, i) => fichiers.indexOf(f) !== i)) signaler('illustrations', `fichier en double ${f}`)
  for (const v of VARIANTES_AMBIANCE) if (!clesBanque.includes(v.type)) signaler('illustrations', `variante d'un type inconnu ${v.type}`)

  if (!(0 <= VALEURS_CARTE.non && VALEURS_CARTE.non < VALEURS_CARTE.bof && VALEURS_CARTE.bof < VALEURS_CARTE.oui && VALEURS_CARTE.oui < VALEURS_CARTE.adore && VALEURS_CARTE.adore <= 100)) {
    signaler('VALEURS_CARTE', 'doivent croître de « non » à « adore », entre 0 et 100')
  }
  const b = BANDES_CARTE
  if (!(b.non[0] === 0 && b.non[1] === b.bof[0] && b.bof[1] === b.oui[0] && b.oui[1] === b.adore[0] && b.adore[1] === 100)) {
    signaler('BANDES_CARTE', 'doivent être contiguës et couvrir 0 à 100')
  }
  for (const r of ['non', 'bof', 'oui', 'adore'] as const) {
    if (!(b[r][0] <= VALEURS_CARTE[r] && VALEURS_CARTE[r] <= b[r][1])) signaler('VALEURS_CARTE', `« ${r} » hors de sa plage`)
  }

  // Identifiants uniques, conditions et contrôles qui pointent vers une question précédente.
  const vus = new Map<string, Question>()
  for (const q of questions) {
    if (vus.has(q.id)) signaler(q.id, 'identifiant en double')
    if (q.condition) {
      const cible = vus.get(q.condition.question)
      if (!cible || cible.format !== 'paire') signaler(q.id, `condition sur ${q.condition.question}, qui n'est pas une paire posée avant`)
    }
    if (q.format === 'paire' && q.controle) {
      const cible = vus.get(q.controle)
      if (!cible || cible.format !== 'paire') signaler(q.id, `miroir de ${q.controle}, absente ou posée après`)
      else if (JSON.stringify(cible.gauche) !== JSON.stringify(q.droite) || JSON.stringify(cible.droite) !== JSON.stringify(q.gauche)) {
        signaler(q.id, `n'est pas le miroir exact de ${q.controle}`)
      }
    }
    vus.set(q.id, q)
  }

  // Cartes seules : un type du profil, un texte.
  for (const q of questions) {
    if (q.format !== 'carte') continue
    if (!clesBanque.includes(q.type)) signaler(q.id, `type inconnu ${q.type}`)
    verifierTexte(q.id, q.texte, false, false, signaler)
  }

  // Paires : une ou deux différences, des valeurs plausibles, des textes cohérents.
  const paires = questions.filter((q): q is QuestionPaire => q.format === 'paire')
  for (const q of paires) {
    for (const [cote, s] of [['gauche', q.gauche], ['droite', q.droite]] as const) {
      if ('cle' in s.type && !clesBanque.includes(s.type.cle)) signaler(q.id, `${cote} : type inconnu ${s.type.cle}`)
      if (s.prix !== undefined && !(s.prix > 0)) signaler(q.id, `${cote} : prix invalide`)
      if (s.trajet !== undefined && !(s.trajet >= 0)) signaler(q.id, `${cote} : trajet invalide`)
      if (s.creneau !== undefined && !(s.creneau > 0 && s.creneau <= 1)) signaler(q.id, `${cote} : créneau hors de ]0, 1]`)
      if (s.attente !== undefined && !(s.attente >= 0)) signaler(q.id, `${cote} : attente invalide`)
      verifierTexte(`${q.id} ${cote}`, s.texte, 'rang' in s.type, s.ambiance !== undefined, signaler)
    }
    const n = differences(q.gauche, q.droite).length
    if (n === 0) signaler(q.id, 'les deux options sont identiques')
    if (n > 2) signaler(q.id, `${n} différences entre les options (deux au plus) : ${differences(q.gauche, q.droite).join(', ')}`)
  }

  // Redondance : chaque poids et l'ambiance mesurés par au moins deux questions distinctes (miroirs exclus).
  const mesures = new Map<string, number>()
  for (const q of questions) {
    if (q.format === 'departage' || (q.format === 'paire' && q.controle)) continue
    for (const d of q.mesure) mesures.set(d, (mesures.get(d) ?? 0) + 1)
  }
  const criteres: Critere[] = ['activity', 'schedule', 'distance', 'budget', 'social']
  for (const d of [...criteres.map(c => `poids:${c}`), 'ambiance']) {
    if ((mesures.get(d) ?? 0) < 2) signaler(d, `mesuré ${mesures.get(d) ?? 0} fois (deux au moins)`)
  }

  // Équilibre des côtés : l'activité préférée ne doit pas être presque toujours du même côté.
  let aGauche = 0, aDroite = 0
  for (const q of paires.filter(p => !p.controle)) {
    const g = 'rang' in q.gauche.type && q.gauche.type.rang === 'prefere'
    const d = 'rang' in q.droite.type && q.droite.type.rang === 'prefere'
    if (g && !d) aGauche++
    if (d && !g) aDroite++
  }
  if (Math.abs(aGauche - aDroite) > 2) signaler('côtés', `activité préférée ${aGauche} fois à gauche, ${aDroite} fois à droite`)

  return problemes
}

/** Attributs qui diffèrent entre deux situations, valeurs neutres appliquées. */
export function differences(a: Situation, b: Situation): string[] {
  const type = (s: Situation) => ('cle' in s.type ? `cle:${s.type.cle}` : `rang:${s.type.rang}`)
  const valeur = <K extends keyof typeof VALEURS_NEUTRES>(s: Situation, k: K) => s[k] ?? VALEURS_NEUTRES[k]
  const ecarts: string[] = []
  if (type(a) !== type(b)) ecarts.push('type')
  for (const k of ['prix', 'trajet', 'ambiance', 'creneau', 'attente'] as const) {
    if (valeur(a, k) !== valeur(b, k)) ecarts.push(k)
  }
  return ecarts
}

const EMOJI = /\p{Extended_Pictographic}/u

function verifierTexte(
  id: string, texte: string, rang: boolean, ambiance: boolean,
  signaler: (id: string, texte: string) => void,
) {
  if (!texte.trim()) signaler(id, 'texte vide')
  if (EMOJI.test(texte)) signaler(id, 'emoji dans le texte (convention du projet)')
  for (const jeton of texte.match(/\{[^}]*\}/g) ?? []) {
    if (jeton !== '{activite}' && jeton !== '{ambiance}') signaler(id, `jeton inconnu ${jeton}`)
  }
  if (rang && !texte.includes('{activite}')) signaler(id, 'type désigné par son rang mais le texte ne le nomme pas ({activite})')
  if (texte.includes('{ambiance}') && !ambiance) signaler(id, '{ambiance} sans ambiance définie')
}
