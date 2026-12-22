// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import { BANDES_CARTE, TYPES, VALEURS_NEUTRES } from './banque'
import type { ProfilDepart } from './modele'
import type { OptionPresentee } from './parcours'
import type { Reponse } from './types'

/**
 * Retour après l'événement (étape 7 du Question Engine).
 *
 * Une fois la sortie passée, chaque participant dit s'il y était, puis note
 * chaque activité du scénario retenu (Pas aimé, Bof, Bien, Génial : les quatre
 * niveaux des cartes du jeu) et la sortie dans l'ensemble.
 *
 * Effet sur le profil : la note d'une activité fixe la note de son type comme
 * une carte du jeu (gardée si elle est déjà dans la plage de la réponse, sinon
 * valeur type de la plage), proposée au récapitulatif ligne par ligne. Le type
 * est celui que le moteur lit (`activity_prefs[type]`) : un type du jeu, un
 * sous-type ou un type personnalisé ; à défaut de note propre, celle du type
 * parent sert de point de départ, comme dans le moteur.
 *
 * Aucun effet sur le Rᵢ en v1 (décidé le 22/12/2026) : présence et
 * satisfaction sont enregistrées pour comparer prédiction et vécu.
 *
 * Les activités sont figées au départ (dans `depart.retour`) : la suite des
 * questions ne dépend que d'elles et des réponses, côté serveur comme côté
 * appli.
 */

export interface ActiviteRetour {
  id: string
  nom: string
  /** Type de l'activité, tel que le moteur le lit dans activity_prefs. */
  type: string
  /** Type parent d'un sous-type, dont la note sert à défaut. */
  parent: string | null
}

export interface InfoRetour {
  evenement: { id: string; nom: string; date: string }
  activites: ActiviteRetour[]
}

export type DepartRetour = ProfilDepart & { retour: InfoRetour }

export function estDepartRetour(depart: ProfilDepart): depart is DepartRetour {
  const r = (depart as Partial<DepartRetour>).retour
  return !!r && typeof r === 'object' && Array.isArray(r.activites) && !!r.evenement
}

// ─── Questions ───────────────────────────────────────────────────────────────

export const QUESTION_PRESENCE = 'R-presence'
export const QUESTION_GLOBALE = 'R-global'
const PREFIXE_ACTIVITE = 'R-activite-'
export const questionActivite = (i: number) => `${PREFIXE_ACTIVITE}${i + 1}`

export const REPONSES_PRESENCE: readonly string[] = ['oui', 'non']
export const REPONSES_NOTE: readonly string[] = [...Object.keys(BANDES_CARTE), 'passe']

export type QuestionRetour =
  | { id: string; format: 'presence' }
  | { id: string; format: 'activite'; activite: ActiviteRetour; option: OptionPresentee }
  | { id: string; format: 'globale' }

const TYPE_PAR_CLE = new Map(TYPES.map(t => [t.cle, t]))

/** Carte d'une activité : son nom, l'illustration de son type (ou de son type parent) s'il y en a une. */
export function optionActivite(a: ActiviteRetour): OptionPresentee {
  const t = TYPE_PAR_CLE.get(a.type) ?? (a.parent ? TYPE_PAR_CLE.get(a.parent) : undefined)
  const type = t?.cle ?? a.type
  return {
    type,
    texte: a.nom,
    illustration: t?.illustration.fichier ?? '',
    miroir: false,
    badges: a.type !== a.nom ? [a.type] : [],
    situation: { type, prix: VALEURS_NEUTRES.prix, trajet: VALEURS_NEUTRES.trajet, ambiance: 3, creneau: 1, attente: 0 },
  }
}

/** Question suivante, ou null : plus rien à demander (absent, ou tout répondu). */
export function prochaineQuestionRetour(info: InfoRetour, reponses: Reponse[]): QuestionRetour | null {
  const repondues = new Map(reponses.map(r => [r.question, r.reponse]))
  const presence = repondues.get(QUESTION_PRESENCE)
  if (presence === undefined) return { id: QUESTION_PRESENCE, format: 'presence' }
  if (presence !== 'oui') return null
  for (const [i, activite] of info.activites.entries()) {
    const id = questionActivite(i)
    if (!repondues.has(id)) return { id, format: 'activite', activite, option: optionActivite(activite) }
  }
  if (!repondues.has(QUESTION_GLOBALE)) return { id: QUESTION_GLOBALE, format: 'globale' }
  return null
}

export function reponsesValides(q: QuestionRetour): readonly string[] {
  return q.format === 'presence' ? REPONSES_PRESENCE : REPONSES_NOTE
}

// ─── Quand demander ──────────────────────────────────────────────────────────

/** Le retour n'est plus signalé (accueil, liste) au-delà : la mémoire de la sortie s'efface. */
export const JOURS_SIGNALEMENT = 30

/** Jour (AAAA-MM-JJ) et minute de la journée à Paris : les sorties sont datées en heure locale. */
export function maintenantParis(d: Date = new Date()): { jour: string; minutes: number } {
  const parties = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(d).map(p => [p.type, p.value]))
  return { jour: `${parties.year}-${parties.month}-${parties.day}`, minutes: Number(parties.hour) * 60 + Number(parties.minute) }
}

/** La sortie est passée une fois sa fenêtre horaire close (minuit si inconnue). */
export function sortiePassee(date: string, finMinutes: number | null, maintenant = maintenantParis()): boolean {
  if (maintenant.jour !== date) return maintenant.jour > date
  return maintenant.minutes >= (finMinutes ?? 24 * 60)
}

/** Jours écoulés depuis la sortie (0 le jour même). */
export function joursDepuis(date: string, maintenant = maintenantParis()): number {
  return Math.round((Date.parse(`${maintenant.jour}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 86_400_000)
}

/** Ce que la fiche d'un événement terminé dit du retour de la personne. */
export type StatutRetour = 'pas_encore' | 'a_donner' | 'en_cours' | 'donne'
