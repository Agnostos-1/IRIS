// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import { DEFAULT_WEIGHTS } from '@/lib/iris/pareto-engine'
import { BANDES_CARTE, TYPES, VERSION_BANQUE } from './banque'
import { estimer, REGLAGES, type Estimation, type Reglages } from './estimation'
import { CRITERES, utilite, type Contexte, type Parametres, type ProfilDepart, type SituationResolue } from './modele'
import { prochaineQuestion, type Presentation } from './parcours'
import type { Critere, Niveau, Reponse, ReponseCarte, ReponsePaire } from './types'

/**
 * Simulation par profils virtuels : des personnes fictives, dont on connaît
 * les vraies préférences, répondent au jeu selon le modèle du moteur, avec du
 * bruit. On compare ensuite ce que l'estimation retrouve à la vérité.
 *
 * Mesure principale : sur des paires d'options tirées au hasard (jamais vues
 * dans le jeu), le profil estimé prédit-il le choix de la personne ? On la
 * compare au profil par défaut et au profil issu des seules cartes.
 *
 * Tout est tiré d'un générateur à graine : mêmes options, mêmes résultats.
 */

/** Générateur pseudo-aléatoire à graine (mulberry32). */
export function creerAlea(graine: number): () => number {
  let a = graine >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function gaussien(alea: () => number): number {
  return Math.sqrt(-2 * Math.log(1 - alea())) * Math.cos(2 * Math.PI * alea())
}

export interface Repondant {
  vrai: Parametres
  contexte: Contexte
  depart: ProfilDepart
}

export interface OptionsReponse {
  /** Netteté des choix de la personne simulée (même échelle que REGLAGES.lambda). */
  lambda: number
  tau: number
  /** Probabilité de répondre la plage voisine à une carte seule. */
  erreurCarte: number
  /** Probabilité de passer une question. */
  passe: number
}

/** Personne plutôt nette dans ses choix ; refaire les mesures avec lambda: 10 pour une personne hésitante. */
export const OPTIONS_REPONSE: OptionsReponse = { lambda: 25, tau: 0.02, erreurCarte: 0.15, passe: 0.02 }

/** Une personne fictive au premier lancement : faits renseignés, goûts inconnus. */
export function repondantVirtuel(alea: () => number): Repondant {
  const brut = CRITERES.map(c => DEFAULT_WEIGHTS[c] * Math.exp(0.6 * gaussien(alea)))
  const somme = brut.reduce((s, x) => s + x, 0)
  const poids = Object.fromEntries(CRITERES.map((c, k) => [c, (brut[k] / somme) * 100])) as Record<Critere, number>
  const prefs = Object.fromEntries(TYPES.map(t => [t.cle, 5 + 90 * alea()]))
  const contexte: Contexte = {
    budget: [15, 25, 30, 40, 60][Math.floor(alea() * 5)],
    transport: ['foot', 'transit', 'car'][Math.floor(alea() * 3)],
    distanceMax: [5, 10, 15, 25][Math.floor(alea() * 4)],
  }
  return {
    vrai: { poids, prefs, ambiance: 1 + 4 * alea() },
    contexte,
    depart: { activity_prefs: {}, weights: null, social_level: null, budget: contexte.budget, transport: contexte.transport, distance_max: contexte.distanceMax },
  }
}

function plage(note: number): Exclude<ReponseCarte, 'passe'> {
  if (note < BANDES_CARTE.non[1]) return 'non'
  if (note < BANDES_CARTE.bof[1]) return 'bof'
  if (note < BANDES_CARTE.oui[1]) return 'oui'
  return 'adore'
}

const sigmoide = (x: number) => 1 / (1 + Math.exp(-x))

export function repondre(r: Repondant, p: Presentation, alea: () => number, o: OptionsReponse = OPTIONS_REPONSE): ReponseCarte | ReponsePaire {
  if (alea() < o.passe) return 'passe'
  if (p.format === 'carte') {
    const juste = plage(r.vrai.prefs[p.option.type])
    if (alea() >= o.erreurCarte) return juste
    const voisines: Record<string, Exclude<ReponseCarte, 'passe'>[]> = { non: ['bof'], bof: ['non', 'oui'], oui: ['bof', 'adore'], adore: ['oui'] }
    const v = voisines[juste]
    return v[Math.floor(alea() * v.length)]
  }
  const ug = utilite(r.vrai, r.contexte, p.gauche.situation)
  const ud = utilite(r.vrai, r.contexte, p.droite.situation)
  const pg = sigmoide(o.lambda * (ug - ud - o.tau))
  const pd = sigmoide(o.lambda * (ud - ug - o.tau))
  const x = alea()
  return x < pg ? 'gauche' : x < pg + pd ? 'droite' : 'les_deux'
}

export function jouerParcours(r: Repondant, alea: () => number, o: OptionsReponse = OPTIONS_REPONSE, max = 100): Reponse[] {
  const reponses: Reponse[] = []
  for (let i = 0; i < max; i++) {
    const p = prochaineQuestion(r.depart, reponses)
    if (!p) break
    reponses.push({
      question: p.id, version: VERSION_BANQUE, reponse: repondre(r, p, alea, o),
      ...(p.format === 'paire' ? { presente: p.presente } : {}),
      le: '2026-12-22T00:00:00Z',
    })
  }
  return reponses
}

/** Option tirée au hasard, pour les paires de contrôle (jamais posées dans le jeu). */
function optionAuHasard(alea: () => number): SituationResolue {
  return {
    type: TYPES[Math.floor(alea() * TYPES.length)].cle,
    prix: 0.4 + 1.4 * alea(),
    trajet: Math.round(5 + 55 * alea()),
    ambiance: (1 + Math.floor(alea() * 5)) as Niveau,
    creneau: [1, 1, 0.8, 0.6][Math.floor(alea() * 4)],
    attente: [0, 0, 30, 60][Math.floor(alea() * 4)],
  }
}

/** Part des paires où le profil estimé désigne la même option que la vérité (quasi-égalités exclues). */
export function accord(vrai: Parametres, estime: Parametres, c: Contexte, paires: [SituationResolue, SituationResolue][]): number {
  let n = 0, bons = 0
  for (const [a, b] of paires) {
    const dv = utilite(vrai, c, a) - utilite(vrai, c, b)
    if (Math.abs(dv) < 0.02) continue
    n++
    if (Math.sign(utilite(estime, c, a) - utilite(estime, c, b)) === Math.sign(dv)) bons++
  }
  return n ? bons / n : 1
}

export interface Mesure {
  reponses: number
  accord: { defaut: number; cartes: number; complet: number }
  ecartPoids: { defaut: number; complet: number }
  ecartPrefs: { defaut: number; cartes: number; complet: number }
  ecartAmbiance: { defaut: number; complet: number }
  constance: Estimation['constance']
}

const moyenneEcart = (a: Record<string, number>, b: Record<string, number>, cles: string[]) =>
  cles.reduce((s, k) => s + Math.abs(a[k] - b[k]), 0) / cles.length

export function mesurer(r: Repondant, reponses: Reponse[], alea: () => number, paires = 300, reglages: Reglages = REGLAGES): Mesure {
  const controle = Array.from({ length: paires }, () => [optionAuHasard(alea), optionAuHasard(alea)] as [SituationResolue, SituationResolue])
  const cles = TYPES.map(t => t.cle)
  const defaut: Parametres = { poids: { ...DEFAULT_WEIGHTS }, prefs: Object.fromEntries(cles.map(t => [t, 50])), ambiance: 3 }
  const nbCartes = reponses.findIndex(x => !/^G\d+$/.test(x.question))
  const cartes = estimer(r.depart, nbCartes < 0 ? reponses : reponses.slice(0, nbCartes), reglages).parametres
  const complet = estimer(r.depart, reponses, reglages)
  const e = complet.parametres
  return {
    reponses: reponses.length,
    accord: { defaut: accord(r.vrai, defaut, r.contexte, controle), cartes: accord(r.vrai, cartes, r.contexte, controle), complet: accord(r.vrai, e, r.contexte, controle) },
    ecartPoids: { defaut: moyenneEcart(r.vrai.poids, defaut.poids, CRITERES), complet: moyenneEcart(r.vrai.poids, e.poids, CRITERES) },
    ecartPrefs: { defaut: moyenneEcart(r.vrai.prefs, defaut.prefs, cles), cartes: moyenneEcart(r.vrai.prefs, cartes.prefs, cles), complet: moyenneEcart(r.vrai.prefs, e.prefs, cles) },
    ecartAmbiance: { defaut: Math.abs(r.vrai.ambiance - 3), complet: Math.abs(r.vrai.ambiance - e.ambiance) },
    constance: complet.constance,
  }
}

/** Lance n profils virtuels et renvoie les mesures individuelles. */
export function simuler(n: number, graine = 1, o: OptionsReponse = OPTIONS_REPONSE, reglages: Reglages = REGLAGES): Mesure[] {
  const alea = creerAlea(graine)
  const mesures: Mesure[] = []
  for (let i = 0; i < n; i++) {
    const r = repondantVirtuel(alea)
    mesures.push(mesurer(r, jouerParcours(r, alea, o), alea, 300, reglages))
  }
  return mesures
}
