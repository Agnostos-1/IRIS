// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

/**
 * Participer à un événement, une fois les disponibilités closes.
 *
 * Avant la clôture (phases 0 à 2), tout invité est concerné et peut répondre.
 * Après, ne participent que ceux qui se sont déclarés disponibles (sûr ou
 * conditionnel) à la date retenue : c'est exactement la population que le
 * moteur retient pour les scénarios, le filtre et le vote. L'organisateur
 * reste concerné quoi qu'il ait répondu : il mène l'événement.
 */

/** Première phase où les réponses de disponibilité ne sont plus acceptées. */
export const PHASE_DISPONIBILITES_CLOSES = 3

/** Ligne factice qui porte les réglages propres à l'événement, pas une réponse. */
export const DATE_REGLAGES = '1970-01-01'

export type Participation =
  /** Avant la clôture, ou disponible à la date retenue, ou organisateur. */
  | 'participant'
  /** N'a pas répondu avant la clôture. */
  | 'sansReponse'
  /** A répondu, mais n'est pas disponible à la date retenue. */
  | 'indisponible'

export interface LigneDisponibilite {
  date: string
  status: string
}

export function participation(opts: {
  phase: number
  organisateur: boolean
  /** Date retenue à la clôture (selected_date.date), si elle existe. */
  dateRetenue: string | null
  /** Mes lignes de disponibilité pour cet événement. */
  lignes: LigneDisponibilite[]
}): Participation {
  if (opts.phase < PHASE_DISPONIBILITES_CLOSES || opts.organisateur) return 'participant'
  const reponses = opts.lignes.filter(l => l.date !== DATE_REGLAGES)
  if (reponses.length === 0) return 'sansReponse'
  const disponible = (l: LigneDisponibilite) => l.status === 'ok' || l.status === 'cond'
  const retenue = opts.dateRetenue
  const ok = retenue ? reponses.some(l => l.date === retenue && disponible(l)) : reponses.some(disponible)
  return ok ? 'participant' : 'indisponible'
}

export function dateRetenueDe(selectedDate: unknown): string | null {
  if (selectedDate && typeof selectedDate === 'object' && 'date' in selectedDate) {
    const d = (selectedDate as { date?: unknown }).date
    return typeof d === 'string' ? d : null
  }
  return null
}
