// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import type { FinalisteFige, ScoredScenario } from './pareto-engine'

/**
 * Finalistes figés à l'ouverture du vote (table vote_finalists).
 *
 * Avant, le vote recalculait tout à chaque affichage : un Rᵢ, un profil ou
 * une disponibilité modifiés pendant le vote pouvaient changer les candidats
 * en cours de route. Ils sont désormais figés une fois pour toutes, avec les
 * votants et la satisfaction de chacun, qui servent au classement par défaut
 * des non-votants puis à l'historique d'équité.
 *
 * La table n'est lisible que par le serveur (RLS sans politique) : elle
 * contient la satisfaction de chaque participant, qu'aucun autre ne doit voir.
 */
export interface FinalistesFiges {
  voterIds: string[]
  finalists: FinalisteFige[]
  frozenAt: string
}

/** Retire du scénario calculé ce qui ne doit pas être stocké : les profils. */
export function figerFinaliste(s: ScoredScenario): FinalisteFige {
  const sc = s.scenario
  return {
    scenario: {
      id: sc.id, date: sc.date, dayLabel: sc.dayLabel,
      activities: sc.activities, timeline: sc.timeline,
      windowStart: sc.windowStart, windowEnd: sc.windowEnd,
      totalCost: sc.totalCost, totalTimeMinutes: sc.totalTimeMinutes, totalWaitMinutes: sc.totalWaitMinutes,
    },
    groupScore: s.groupScore,
    perUser: s.perUser.map(u => ({ userId: u.userId, uPrime: u.uPrime, ri: u.ri, fB: u.fB, fS: u.fS, fD: u.fD })),
  }
}

export async function figerFinalistes(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  adminSupabase: any,
  eventId: string,
  finalists: ScoredScenario[],
  // Sans écraser une version déjà figée : pour les votes ouverts avant cette
  // table, figés au premier passage. Le premier qui écrit fait foi.
  options: { seulementSiAbsent?: boolean } = {},
): Promise<void> {
  // Votants : les participants du premier finaliste, comme le faisait la route du vote.
  const voterIds = finalists[0]?.scenario.activeUsers.map(u => u.userId) ?? []
  const { error } = await adminSupabase.from('vote_finalists').upsert(
    {
      event_id: eventId,
      voter_ids: voterIds,
      finalists: finalists.map(figerFinaliste),
      frozen_at: new Date().toISOString(),
    },
    { onConflict: 'event_id', ignoreDuplicates: options.seulementSiAbsent === true },
  )
  if (error) throw new Error(`Impossible de figer les finalistes : ${error.message}`)
}

export async function lireFinalistes(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  adminSupabase: any,
  eventId: string,
): Promise<FinalistesFiges | null> {
  const { data, error } = await adminSupabase
    .from('vote_finalists')
    .select('voter_ids, finalists, frozen_at')
    .eq('event_id', eventId)
    .maybeSingle()
  if (error) throw new Error(`Impossible de lire les finalistes figés : ${error.message}`)
  if (!data) return null
  return { voterIds: data.voter_ids ?? [], finalists: data.finalists ?? [], frozenAt: data.frozen_at }
}

/** Après un vote « aucun de ces scénarios » : le prochain tour figera les siens. */
export async function oublierFinalistes(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  adminSupabase: any,
  eventId: string,
): Promise<void> {
  const { error } = await adminSupabase.from('vote_finalists').delete().eq('event_id', eventId)
  if (error) throw new Error(`Impossible d'effacer les finalistes figés : ${error.message}`)
}
