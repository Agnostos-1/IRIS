// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import { arrondirPoids } from '@/app/app/_lib/profil'
import { BANDES_CARTE, TYPES } from './banque'
import { CRITERES, contexteDe, poidsDe, utilite, type Contexte, type Parametres, type ProfilDepart, type SituationResolue } from './modele'
import {
  SITUATION_DEPARTAGE, ambianceEstimee, estDepartage, etatVivant, niveauIdeal, questionDe, situationEnregistree,
} from './parcours'
import type { Critere, Reponse } from './types'

/**
 * Estimation du profil à partir des réponses.
 *
 * Modèle de choix : devant deux options, la personne choisit plus souvent
 * celle dont l'utilité (calculée comme le moteur, ./modele.ts) est la plus
 * grande, d'autant plus nettement que l'écart est grand (modèle logistique
 * avec zone d'indifférence, qui donne aussi un sens à « Les deux me vont »).
 * On retient les préférences qui rendent l'ensemble des réponses le plus
 * probable, en restant ancré au profil de départ : une réponse isolée, ou
 * contradictoire, ne déplace pas tout.
 *
 * Chaque carte seule fixe la plage de la note du type ; l'estimation l'affine
 * sans l'en sortir. Calcul déterministe : mêmes réponses, même résultat.
 */

export const REGLAGES = {
  /**
   * Netteté supposée des choix : à écart d'utilité de 0,1, environ 3 chances
   * sur 4 de choisir la meilleure option. Volontairement prudente : en
   * simulation, 15 fait aussi bien que la vraie valeur pour des personnes
   * nettes (25) et mieux pour des hésitantes (10). À recaler sur la constance
   * observée aux questions miroirs une fois les premières réponses réelles.
   */
  lambda: 15,
  /** Demi-largeur de la zone d'indifférence, en utilité. */
  tau: 0.02,
  /** Ancrage au départ : écart-type a priori, en points de poids. */
  sigmaPoids: 12,
  /** Idem pour les notes d'activité (en points sur 100). */
  sigmaPref: 15,
  /** Idem pour l'ambiance (en niveaux). */
  sigmaAmbiance: 1.2,
  iterations: 400,
}
export type Reglages = typeof REGLAGES

interface Observation {
  question: string
  gauche: SituationResolue
  droite: SituationResolue
  reponse: 'gauche' | 'droite' | 'les_deux'
}

export interface Estimation {
  /** Valeurs continues retenues. */
  parametres: Parametres
  /** Valeurs pour le profil : poids arrondis (somme 100), notes entières, ambiance de 1 à 5. */
  profil: { weights: Record<Critere, number>; activity_prefs: Record<string, number>; social_level: number }
  /** Types dont la note vient du jeu (carte répondue ou type présenté dans une paire). */
  typesTouches: string[]
  /** Questions miroirs : combien ont reçu la même réponse que l'original. */
  constance: { controles: number; concordants: number }
  /** Paires prises en compte (hors « Passer » et « Aucun des deux »). */
  observations: number
}

const logSigmoide = (x: number) => (x >= 0 ? -Math.log1p(Math.exp(-x)) : x - Math.log1p(Math.exp(x)))
const sigmoide = (x: number) => 1 / (1 + Math.exp(-x))
const logit = (p: number) => Math.log(p / (1 - p))
const pince = (p: number) => Math.min(1 - 1e-4, Math.max(1e-4, p))

/** Transforme les réponses en observations comparables (situations telles que présentées). */
export function observations(depart: ProfilDepart, reponses: Reponse[]): Observation[] {
  const obs: Observation[] = []
  for (const [i, r] of reponses.entries()) {
    if (r.reponse !== 'gauche' && r.reponse !== 'droite' && r.reponse !== 'les_deux') continue
    if (!r.presente?.gauche || !r.presente.droite) continue
    // Ambiance de repli si une ancienne réponse ne l'avait pas enregistrée : celle estimée à ce moment-là.
    const repli = niveauIdeal(ambianceEstimee(etatVivant(depart, reponses.slice(0, i))))
    if (estDepartage(r.question)) {
      obs.push({ question: r.question, reponse: r.reponse,
        gauche: situationEnregistree(SITUATION_DEPARTAGE, r.presente.gauche, repli),
        droite: situationEnregistree(SITUATION_DEPARTAGE, r.presente.droite, repli) })
      continue
    }
    const q = questionDe(r.question)
    if (q?.format !== 'paire') continue
    obs.push({ question: r.question, reponse: r.reponse,
      gauche: situationEnregistree(q.gauche, r.presente.gauche, repli),
      droite: situationEnregistree(q.droite, r.presente.droite, repli) })
  }
  return obs
}

/** Log-vraisemblance d'une réponse, pour un écart d'utilité gauche − droite. */
export function logVraisemblance(ecart: number, reponse: Observation['reponse'], reglages: Reglages = REGLAGES): number {
  const { lambda, tau } = reglages
  if (reponse === 'gauche') return logSigmoide(lambda * (ecart - tau))
  if (reponse === 'droite') return logSigmoide(lambda * (-ecart - tau))
  const egal = 1 - sigmoide(lambda * (ecart - tau)) - sigmoide(lambda * (-ecart - tau))
  return Math.log(Math.max(egal, 1e-12))
}

export function estimer(depart: ProfilDepart, reponses: Reponse[], reglages: Reglages = REGLAGES): Estimation {
  const contexte: Contexte = contexteDe(depart)
  const etat = etatVivant(depart, reponses)
  const obs = observations(depart, reponses)
  const cles = TYPES.map(t => t.cle)

  // Départ et plages.
  const poids0 = poidsDe(depart)
  const bandes = cles.map(t => (etat.niveaux[t] ? BANDES_CARTE[etat.niveaux[t]] : [0, 100]) as readonly [number, number])
  const centres = cles.map(t => etat.prefsCartes[t])
  const ambiance0 = depart.social_level ?? 3

  // Paramètres libres : 5 logits de poids, une variable par type, une pour l'ambiance.
  const n = CRITERES.length + cles.length + 1
  const theta = new Float64Array(n)
  CRITERES.forEach((c, k) => { theta[k] = Math.log(Math.max(poids0[c], 0.5)) })
  cles.forEach((_, j) => {
    const [bas, haut] = bandes[j]
    theta[CRITERES.length + j] = logit(pince((centres[j] - bas) / (haut - bas)))
  })
  theta[n - 1] = logit(pince((ambiance0 - 1) / 4))

  const decoder = (th: Float64Array): Parametres => {
    const exp = CRITERES.map((_, k) => Math.exp(th[k]))
    const somme = exp.reduce((s, x) => s + x, 0)
    const poids = Object.fromEntries(CRITERES.map((c, k) => [c, (exp[k] / somme) * 100])) as Record<Critere, number>
    const prefs: Record<string, number> = {}
    cles.forEach((t, j) => { const [bas, haut] = bandes[j]; prefs[t] = bas + (haut - bas) * sigmoide(th[CRITERES.length + j]) })
    return { poids, prefs, ambiance: 1 + 4 * sigmoide(th[n - 1]) }
  }

  const objectif = (th: Float64Array): number => {
    const p = decoder(th)
    let f = 0
    for (const o of obs) f += logVraisemblance(utilite(p, contexte, o.gauche) - utilite(p, contexte, o.droite), o.reponse, reglages)
    for (const c of CRITERES) f -= (p.poids[c] - poids0[c]) ** 2 / (2 * reglages.sigmaPoids ** 2)
    cles.forEach((t, j) => { f -= (p.prefs[t] - centres[j]) ** 2 / (2 * reglages.sigmaPref ** 2) })
    f -= (p.ambiance - ambiance0) ** 2 / (2 * reglages.sigmaAmbiance ** 2)
    return f
  }

  // Montée de gradient à pas adaptatif ; gradient par différences centrées.
  let valeur = objectif(theta)
  let pas = 0.5
  const grad = new Float64Array(n)
  const essai = new Float64Array(n)
  for (let it = 0; it < reglages.iterations && pas > 1e-7; it++) {
    for (let i = 0; i < n; i++) {
      const v = theta[i]
      theta[i] = v + 1e-5; const plus = objectif(theta)
      theta[i] = v - 1e-5; const moins = objectif(theta)
      theta[i] = v
      grad[i] = (plus - moins) / 2e-5
    }
    const norme = Math.sqrt(grad.reduce((s, g) => s + g * g, 0))
    if (norme < 1e-9) break
    for (let i = 0; i < n; i++) essai[i] = theta[i] + (pas * grad[i]) / norme
    const nouvelle = objectif(essai)
    if (nouvelle > valeur) { theta.set(essai); valeur = nouvelle; pas *= 1.3 } else { pas *= 0.5 }
  }

  const parametres = decoder(theta)
  const touches = new Set<string>(Object.keys(etat.niveaux))
  for (const o of obs) { touches.add(o.gauche.type); touches.add(o.droite.type) }
  const typesTouches = cles.filter(t => touches.has(t))

  return {
    parametres,
    profil: {
      weights: arrondirPoids(parametres.poids) as Record<Critere, number>,
      activity_prefs: Object.fromEntries(typesTouches.map(t => [t, Math.round(parametres.prefs[t])])),
      social_level: niveauIdeal(parametres.ambiance),
    },
    typesTouches,
    constance: constance(reponses),
    observations: obs.length,
  }
}

/** Questions miroirs : la réponse concorde si elle désigne la même option (côtés inversés). */
export function constance(reponses: Reponse[]): Estimation['constance'] {
  let controles = 0, concordants = 0
  for (const r of reponses) {
    const q = questionDe(r.question)
    if (q?.format !== 'paire' || !q.controle) continue
    const original = reponses.find(x => x.question === q.controle)
    const valides = ['gauche', 'droite', 'les_deux']
    if (!original || !valides.includes(original.reponse) || !valides.includes(r.reponse)) continue
    controles++
    const attendu = original.reponse === 'gauche' ? 'droite' : original.reponse === 'droite' ? 'gauche' : 'les_deux'
    if (r.reponse === attendu) concordants++
  }
  return { controles, concordants }
}

