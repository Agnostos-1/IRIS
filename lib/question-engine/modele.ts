// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import { DEFAULT_WEIGHTS, factorActivity, factorBudget, factorSocial } from '@/lib/iris/pareto-engine'
import { SPEED, type DBUser } from '@/lib/iris/scenario-engine'
import { normaliserPoids } from '@/app/app/_lib/profil'
import type { Critere } from './types'

/**
 * Le modèle de choix du Question Engine : l'utilité qu'une personne retire
 * d'une option, calculée comme le fait le moteur (lib/iris/pareto-engine.ts,
 * computeUserUtility) pour un scénario d'une seule activité.
 *
 * Les facteurs activité, ambiance et budget appellent directement les
 * fonctions du moteur ; distance et horaires reprennent ses formules, faute de
 * coordonnées et de chronologie dans une option de jeu. Un contrôle compare ce
 * calcul à computeUserUtility sur des scénarios construits pour l'occasion :
 * si le moteur change, il échoue.
 */

export const CRITERES: Critere[] = ['activity', 'schedule', 'distance', 'budget', 'social']

/** Les faits du profil, demandés directement : ils fixent l'échelle des prix et des trajets. */
export interface Contexte {
  /** Budget par personne, en euros (30 si absent, comme le moteur). */
  budget: number
  /** Moyen de transport, pour convertir les minutes de trajet en kilomètres. */
  transport: string
  /** Distance de référence du facteur distance, en kilomètres (15 si absente). */
  distanceMax: number
}

/** Ce que le jeu estime : les mêmes grandeurs que le profil, en valeurs continues. */
export interface Parametres {
  /** Note par type, de 0 à 100. */
  prefs: Record<string, number>
  /** Les cinq poids, somme 100. */
  poids: Record<Critere, number>
  /** Ambiance préférée, de 1 à 5 (continue ; arrondie pour le profil). */
  ambiance: number
}

/** Une option telle que présentée, rangs et valeurs neutres résolus. */
export interface SituationResolue {
  type: string
  /** Prix en part du budget. */
  prix: number
  /** Trajet aller, en minutes. */
  trajet: number
  /** Ambiance de l'activité, de 1 à 5. */
  ambiance: number
  /** Part de la sortie dans le créneau, de 0 à 1. */
  creneau: number
  /** Attente sur place, en minutes. */
  attente: number
}

export interface ProfilDepart {
  activity_prefs: Record<string, number> | null
  weights: Record<string, number> | null
  social_level: number | null
  budget: number | null
  transport: string | null
  distance_max: number | null
}

export function contexteDe(profil: ProfilDepart): Contexte {
  return {
    // Un budget nul rendrait le facteur budget indéfini (division par zéro).
    budget: Math.max(1, profil.budget ?? 30),
    transport: profil.transport || 'transit',
    distanceMax: Math.max(1, profil.distance_max ?? 15),
  }
}

/** Poids du profil ramenés à une somme de 100, ou poids par défaut du moteur. */
export function poidsDe(profil: ProfilDepart): Record<Critere, number> {
  const base = profil.weights && Object.keys(profil.weights).length ? profil.weights : DEFAULT_WEIGHTS
  return normaliserPoids(base) as Record<Critere, number>
}

/** Vitesse retenue par le moteur pour ce moyen de transport (20 km/h à défaut). */
export function vitesse(transport: string): number {
  return SPEED[transport] ?? 20
}

/** Kilomètres aller-retour pour un trajet aller de tant de minutes. */
export function kilometresAllerRetour(minutes: number, transport: string): number {
  return 2 * (minutes / 60) * vitesse(transport)
}

export interface Facteurs { fA: number; fO: number; fB: number; fD: number; fS: number }

export function facteurs(p: Parametres, c: Contexte, s: SituationResolue): Facteurs {
  const personne = { activity_prefs: p.prefs, social_level: p.ambiance } as unknown as DBUser
  const fA = factorActivity(personne, { type: s.type }).value
  const fO = factorSocial(personne, { social_level: s.ambiance })
  const fB = factorBudget(c.budget, s.prix * c.budget)
  // Moteur : exp(-km aller-retour / (2 × distance_max)), factorDistanceRoundTrip.
  const fD = Math.exp(-kilometresAllerRetour(s.trajet, c.transport) / (2 * c.distanceMax))
  // Moteur : part du créneau × (1 − min(0,5 ; attente / 180)), factorSchedule.
  const fS = s.creneau * (1 - Math.min(0.5, s.attente / 180))
  return { fA, fO, fB, fD, fS }
}

/** Utilité de l'option, de 0 à 1, comme computeUserUtility (Rᵢ = 1, une seule activité). */
export function utilite(p: Parametres, c: Contexte, s: SituationResolue): number {
  const { fA, fO, fB, fD, fS } = facteurs(p, c, s)
  const w = p.poids
  const groupe = w.activity + w.social
  const rA = groupe > 0 ? w.activity / groupe : 0.5
  const rO = groupe > 0 ? w.social / groupe : 0.5
  const uActivites = (Math.tanh(2 * (rA * fA + rO * fO) - 1) + 1) / 2
  return (groupe / 100) * uActivites + (w.schedule / 100) * fS + (w.budget / 100) * fB + (w.distance / 100) * fD
}
