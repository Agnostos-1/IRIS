// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import type { Scenario } from './scenarios'

/**
 * Phase 6 — le vote.
 *
 * Chaque participant classe les finalistes, figés à l'ouverture du vote, du
 * préféré au moins aimé. L'option « aucun de ces scénarios » se classe comme
 * les autres : ce qui est placé sous elle ne convient pas. Le gagnant est celui
 * qui bat tous les autres en duel (méthode de Condorcet).
 *
 * Le vote se termine quand tous les participants ont voté, ou à l'échéance.
 * Qui n'a pas voté reçoit alors le classement de sa satisfaction calculée.
 * Si « aucun » l'emporte, l'événement revient à la phase Activités.
 */

export const PHASE_VOTE = 6

/** Identifiant de l'option « aucun de ces scénarios », côté serveur. */
export const AUCUN = 'NONE'

export interface Candidat extends Pick<Scenario,
  | 'id' | 'date' | 'dayLabel' | 'activities' | 'timeline' | 'windowStart'
  | 'windowEnd' | 'totalCost' | 'totalTimeMinutes' | 'totalWaitMinutes' | 'participantCount'
> {
  groupScore: number
  /** Ma satisfaction calculée, figée à l'ouverture du vote. */
  monScore: number | null
}

export interface Avancement {
  ontVote: number
  total: number
  /** Clôture automatique, au format ISO. */
  echeance: string | null
}

export type DonneesVote =
  | {
      nom: 'ouvert'
      evenement: { id: string; name: string; createdBy: string }
      candidats: Candidat[]
      /** Mon classement enregistré, ou null si je n'ai pas encore voté. */
      monClassement: string[] | null
      /** Faux si je ne fais pas partie des participants figés du vote. */
      peutVoter: boolean
      avancement: Avancement
    }
  | { nom: 'termine'; suite: SuiteDuVote }

/** Après le vote : un gagnant (résultats), ou retour aux activités. */
export type SuiteDuVote = 'resultats' | 'activites'

function suiteDe(redirectTo: unknown): SuiteDuVote {
  return redirectTo === 'activities' ? 'activites' : 'resultats'
}

export async function chargerVote(evenementId: string): Promise<DonneesVote> {
  const reponse = await fetch(`/api/events/${evenementId}/vote`, { cache: 'no-store' })
  const d = await reponse.json().catch(() => ({}))
  if (!reponse.ok) {
    throw new Error(
      reponse.status === 401 ? 'Votre session a expiré. Reconnectez-vous.'
      : reponse.status === 404 ? 'Cet événement est introuvable.'
      : d.error ?? `Le serveur a répondu ${reponse.status}.`
    )
  }
  if (d.concluded) return { nom: 'termine', suite: suiteDe(d.redirectTo) }
  return {
    nom: 'ouvert',
    evenement: { id: d.event.id, name: d.event.name, createdBy: d.event.created_by },
    candidats: (d.candidates ?? []).map((c: Record<string, unknown>) => ({
      id: c.id, date: c.date ?? '', dayLabel: c.dayLabel,
      activities: c.activities, timeline: c.timeline,
      windowStart: c.windowStart, windowEnd: c.windowEnd,
      totalCost: c.totalCost, totalTimeMinutes: c.totalTimeMinutes,
      totalWaitMinutes: c.totalWaitMinutes ?? 0,
      participantCount: c.participantCount ?? 0,
      groupScore: c.groupScore, monScore: c.myScore ?? null,
    }) as Candidat),
    monClassement: Array.isArray(d.myRanking) ? d.myRanking : null,
    peutVoter: d.canVote !== false,
    avancement: {
      ontVote: d.progress?.votedCount ?? 0,
      total: d.progress?.totalParticipants ?? 0,
      echeance: d.progress?.deadlineISO ?? null,
    },
  }
}

/**
 * Enregistre mon classement. Je peux le modifier tant que le vote est ouvert.
 * Renvoie la suite si mon vote était le dernier attendu et l'a conclu.
 */
export async function voter(evenementId: string, classement: string[]): Promise<SuiteDuVote | null> {
  const reponse = await fetch(`/api/events/${evenementId}/vote`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ranking: classement }),
  })
  const d = await reponse.json().catch(() => ({}))
  if (!reponse.ok) {
    throw new Error(
      reponse.status === 401 ? 'Votre session a expiré. Reconnectez-vous.'
      : d.error ?? `Le serveur a répondu ${reponse.status}.`
    )
  }
  if (d.ok !== true) throw new Error('Réponse inattendue du serveur : le vote n\u2019a pas été enregistré.')
  return d.concluded ? suiteDe(d.redirectTo) : null
}

/**
 * Le classement que reçoit qui ne vote pas : du plus satisfaisant pour soi au
 * moins satisfaisant, « aucun » en dernier. Même règle que le serveur.
 */
export function classementParDefaut(candidats: Candidat[]): string[] {
  const tries = [...candidats].sort((a, b) => (b.monScore ?? 0) - (a.monScore ?? 0))
  return [...tries.map(c => c.id), AUCUN]
}

/** Mon classement enregistré, s'il correspond encore aux candidats ; sinon celui par défaut. */
export function classementDeDepart(candidats: Candidat[], enregistre: string[] | null): string[] {
  const attendus = new Set([...candidats.map(c => c.id), AUCUN])
  if (enregistre && enregistre.length === attendus.size && enregistre.every(id => attendus.has(id))) {
    return [...enregistre]
  }
  return classementParDefaut(candidats)
}

export function deplacer(classement: string[], index: number, sens: -1 | 1): string[] {
  const cible = index + sens
  if (cible < 0 || cible >= classement.length) return classement
  const copie = [...classement]
  ;[copie[index], copie[cible]] = [copie[cible], copie[index]]
  return copie
}

export function memesClassements(a: string[] | null, b: string[]): boolean {
  return a !== null && a.length === b.length && a.every((id, i) => id === b[i])
}

/** « Clôture automatique lundi 24 décembre à 18 h 05 ». */
export function formaterEcheance(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const jour = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  const h = d.getHours(), m = d.getMinutes()
  return `${jour} à ${h} h${m ? ` ${String(m).padStart(2, '0')}` : ''}`
}
