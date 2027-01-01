// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

// Quorum d'un événement : nombre minimum de personnes disponibles à une même
// date pour que cette date puisse être retenue (décision du 31/12/2026).
//
// Il ne joue que si l'organisateur l'a demandé ET fixé une date limite de
// réponse : sans échéance, il suffirait d'attendre. Rien n'est automatique :
// tant qu'aucune date ne l'atteint, la clôture est refusée, et l'organisateur
// repousse la date limite, baisse le quorum ou annule.

import { DATE_REGLAGES } from './participation'

export const QUORUM_MIN = 2
export const QUORUM_MAX = 50

/** Quorum à appliquer, ou null s'il n'y en a pas. */
export function quorumActif(ev: { quorum?: number | null; deadline?: string | null }): number | null {
  return ev.quorum && ev.quorum >= QUORUM_MIN && ev.deadline ? ev.quorum : null
}

export function quorumValide(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= QUORUM_MIN && v <= QUORUM_MAX
}

/** Date limite au format AAAA-MM-JJ (une heure éventuelle est tolérée). */
export function echeanceValide(v: unknown): v is string {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) && !Number.isNaN(new Date(v).getTime())
}

/** 2027-01-09 (heure éventuelle ignorée) → « samedi 9 janvier ». */
export function formaterJour(date: string): string {
  return new Date(`${date.slice(0, 10)}T00:00:00Z`)
    .toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
}

/** Disponible, sûr ou peut-être : la population que retient aussi participation(). */
export const estDisponible = (statut: string | undefined) => statut === 'ok' || statut === 'cond'

/** Personnes disponibles par date, d'après les seules réponses envoyées. */
export function disponiblesParDate(
  reponses: { submitted: boolean; statuses?: Record<string, string> }[],
): Record<string, number> {
  const total: Record<string, number> = {}
  for (const r of reponses) {
    if (!r.submitted) continue
    for (const [date, statut] of Object.entries(r.statuses ?? {})) {
      if (date !== DATE_REGLAGES && estDisponible(statut)) total[date] = (total[date] ?? 0) + 1
    }
  }
  return total
}
