// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import { arrondirPoids } from '@/app/app/_lib/profil'
import { BANDES_CARTE } from './banque'
import { estimer } from './estimation'
import { CRITERES, poidsDe, type ProfilDepart } from './modele'
import { etatVivant, noteApresCarte } from './parcours'
import { questionActivite, type InfoRetour } from './retour'
import type { Critere, Reponse, ReponseCarte } from './types'

/**
 * Récapitulatif « avant → après » d'une partie : ce que les réponses
 * changeraient dans le profil, ligne par ligne. Rien n'est écrit ici.
 *
 * L'estimation part du profil copié au début de la partie ; la comparaison se
 * fait avec le profil tel qu'il est maintenant (il a pu être modifié à la main
 * entre-temps). Seuls les changements nets sont proposés.
 */

/** Écart minimal d'une note pour la proposer : le pas du curseur de la page Profil. */
export const SEUIL_NOTE = 5
/**
 * Écart minimal du poids qui bouge le plus pour proposer les poids. En
 * simulation (300 profils), un changement plus faible ne rapproche pas les
 * poids de la vérité ; au-delà de 8 points, il les en rapproche nettement chez
 * les personnes nettes, à peine chez les hésitantes.
 */
export const SEUIL_POIDS = 8
/** Valeurs prises par le moteur quand le profil n'en a pas. */
export const NOTE_NEUTRE = 50
export const AMBIANCE_NEUTRE = 3

export interface ProfilActuel {
  activity_prefs: Record<string, number> | null
  weights: Record<string, number> | null
  social_level: number | null
}

export type NiveauCarte = Exclude<ReponseCarte, 'passe'>

export type Ligne =
  | {
      cle: `note:${string}`; genre: 'note'; type: string
      /** Note actuelle, ou null si le type n'a jamais été noté. */
      avant: number | null; apres: number
      /** Réponse à la carte du type, ou null s'il n'a été vu que dans des paires. */
      carte: NiveauCarte | null
      /** Retour après un événement : type parent d'un sous-type. */
      parent?: string
      /** Sous-type sans note propre : note du parent, que le moteur utilisait jusqu'ici. */
      herite?: number
    }
  | { cle: 'poids'; genre: 'poids'; avant: Record<Critere, number>; apres: Record<Critere, number> }
  | { cle: 'ambiance'; genre: 'ambiance'; avant: number | null; apres: number }

export type LigneNote = Extract<Ligne, { genre: 'note' }>

export interface Recapitulatif {
  /** Changements proposés : notes (de la plus haute à la plus basse), puis poids, puis ambiance. */
  lignes: Ligne[]
  /** Types vus dans le jeu dont la note ne change pas, ou trop peu pour être proposée. */
  confirmes: string[]
  /** Les poids ont bougé, mais pas assez pour que le changement soit fiable. */
  poidsEcartes: boolean
  /** Retour après un événement : type parent de chaque sous-type cité (lignes et confirmés). */
  parents?: Record<string, string>
  reponses: number
}

const nombre = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

/** Poids d'un profil sur l'échelle de la page Profil : entiers, somme 100, ordre des critères. */
function poidsAffiches(weights: Record<string, number> | null): Record<Critere, number> {
  const p = arrondirPoids(poidsDe({ weights } as ProfilDepart))
  return Object.fromEntries(CRITERES.map(c => [c, p[c] ?? 0])) as Record<Critere, number>
}

export function recapituler(depart: ProfilDepart, reponses: Reponse[], profil: ProfilActuel): Recapitulatif {
  const estimation = estimer(depart, reponses)
  const niveaux = etatVivant(depart, reponses).niveaux
  const lignes: Ligne[] = []
  const confirmes: string[] = []

  const notes: LigneNote[] = []
  for (const type of estimation.typesTouches) {
    const apres = estimation.profil.activity_prefs[type]
    const avant = nombre(profil.activity_prefs?.[type])
    if (Math.abs(apres - (avant ?? NOTE_NEUTRE)) < SEUIL_NOTE) { confirmes.push(type); continue }
    notes.push({ cle: `note:${type}`, genre: 'note', type, avant: avant === null ? null : Math.round(avant), apres, carte: niveaux[type] ?? null })
  }
  notes.sort((a, b) => b.apres - a.apres)
  lignes.push(...notes)

  const avantPoids = poidsAffiches(profil.weights)
  const apresPoids = Object.fromEntries(CRITERES.map(c => [c, estimation.profil.weights[c]])) as Record<Critere, number>
  const ecartPoids = Math.max(...CRITERES.map(c => Math.abs(apresPoids[c] - avantPoids[c])))
  if (ecartPoids >= SEUIL_POIDS) lignes.push({ cle: 'poids', genre: 'poids', avant: avantPoids, apres: apresPoids })

  const avantAmbiance = nombre(profil.social_level)
  const apresAmbiance = estimation.profil.social_level
  if (apresAmbiance !== (avantAmbiance ?? AMBIANCE_NEUTRE)) {
    lignes.push({ cle: 'ambiance', genre: 'ambiance', avant: avantAmbiance, apres: apresAmbiance })
  }

  return { lignes, confirmes, poidsEcartes: ecartPoids > 0 && ecartPoids < SEUIL_POIDS, reponses: reponses.length }
}

/** Même valeur proposée (les poids se comparent critère par critère). */
export function memeValeur(ligne: Ligne, valeur: unknown): boolean {
  if (ligne.genre !== 'poids') return valeur === ligne.apres
  if (!valeur || typeof valeur !== 'object') return false
  const v = valeur as Record<string, unknown>
  return CRITERES.every(c => v[c] === ligne.apres[c])
}

export type Choix =
  | { ok: true; modifications: Partial<ProfilActuel>; acceptees: Ligne[]; refusees: Ligne[] }
  | { ok: false }

/**
 * Modifications à écrire pour les lignes acceptées. `acceptes` associe la clé
 * de chaque ligne acceptée à la valeur affichée : si le récapitulatif a changé
 * depuis (profil modifié ailleurs), le choix est refusé plutôt que d'écrire
 * une valeur que la personne n'a pas vue.
 */
export function choisir(profil: ProfilActuel, recap: Recapitulatif, acceptes: Record<string, unknown>): Choix {
  const parCle = new Map(recap.lignes.map(l => [l.cle as string, l]))
  for (const [cle, valeur] of Object.entries(acceptes)) {
    const ligne = parCle.get(cle)
    if (!ligne || !memeValeur(ligne, valeur)) return { ok: false }
  }
  const acceptees = recap.lignes.filter(l => l.cle in acceptes)
  const refusees = recap.lignes.filter(l => !(l.cle in acceptes))

  const modifications: Partial<ProfilActuel> = {}
  const notes = acceptees.filter(l => l.genre === 'note')
  if (notes.length) {
    modifications.activity_prefs = { ...(profil.activity_prefs ?? {}) }
    for (const l of notes) modifications.activity_prefs[l.type] = l.apres
  }
  for (const l of acceptees) {
    if (l.genre === 'poids') modifications.weights = { ...l.apres }
    if (l.genre === 'ambiance') modifications.social_level = l.apres
  }
  return { ok: true, modifications, acceptees, refusees }
}

// ─── Retour après un événement ───────────────────────────────────────────────

/**
 * Notes proposées, comparées au profil actuel. Même forme que le récapitulatif
 * du jeu (lignes `note:<type>`), donc même écran et même écriture. Une
 * activité passée ne change rien ; deux activités du même type se suivent
 * comme deux cartes, la seconde partant du résultat de la première.
 */
export function recapitulerRetour(info: InfoRetour, reponses: Reponse[], profil: ProfilActuel): Recapitulatif {
  const prefs = profil.activity_prefs ?? {}
  const parType = new Map<string, { avant: number | null; herite: number | null; depart: number; apres: number; carte: NiveauCarte }>()
  const parents: Record<string, string> = {}
  for (const [i, a] of info.activites.entries()) {
    const r = reponses.find(x => x.question === questionActivite(i))
    if (!r || !Object.hasOwn(BANDES_CARTE, r.reponse)) continue
    const carte = r.reponse as NiveauCarte
    const direct = nombre(prefs[a.type])
    if (a.parent) parents[a.type] = a.parent
    // Ce que le moteur utilise aujourd'hui pour ce type : sa note, sinon celle du parent, sinon neutre.
    const herite = direct === null && a.parent ? nombre(prefs[a.parent]) : null
    const effective = direct ?? herite ?? NOTE_NEUTRE
    const precedent = parType.get(a.type)
    const base = precedent?.apres ?? effective
    parType.set(a.type, { avant: direct, herite, depart: precedent?.depart ?? effective, apres: noteApresCarte(base, carte), carte })
  }

  const notes: LigneNote[] = []
  const confirmes: string[] = []
  for (const [type, n] of parType) {
    if (Math.abs(n.apres - n.depart) < SEUIL_NOTE) { confirmes.push(type); continue }
    notes.push({
      cle: `note:${type}`, genre: 'note', type, avant: n.avant === null ? null : Math.round(n.avant), apres: n.apres, carte: n.carte,
      ...(parents[type] ? { parent: parents[type] } : {}),
      ...(n.herite !== null ? { herite: Math.round(n.herite) } : {}),
    })
  }
  notes.sort((a, b) => b.apres - a.apres)
  return { lignes: notes, confirmes, poidsEcartes: false, reponses: reponses.length, ...(Object.keys(parents).length ? { parents } : {}) }
}
