// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import type { FinalisteFige, ParetoResult, ScoredScenario } from './pareto-engine'

/**
 * Le filtre d'équité figé (table vote_finalists).
 *
 * Règle du processus : personne ne voit les scores tant que la liste des
 * scénarios n'est pas arrêtée, et une fois qu'ils sont visibles, on ne revient
 * plus en arrière (sauf s'il ne reste aucun finaliste). Le calcul est donc fait
 * UNE fois, à la validation des scénarios, et figé : l'écran du filtre, le
 * vote, le classement par défaut des non-votants et l'historique d'équité
 * partent tous de cette version. Modifier ses préférences après avoir vu ses
 * scores ne change plus rien.
 *
 * La table n'est lisible que par le serveur (RLS sans politique) : elle
 * contient la satisfaction de chaque participant, qu'aucun autre ne doit voir.
 */
export interface FinalistesFiges {
  voterIds: string[]
  finalists: FinalisteFige[]
  frozenAt: string
  /** Absente pour les votes figés avant que le filtre ne le soit. */
  evaluation: EvaluationFigee | null
}

export type StatutFiltre = 'finalist' | 'dominated' | 'belowCutoff'

/** Tout ce que l'écran du filtre affiche, en dehors des finalistes. */
export interface EvaluationFigee {
  /** Tous les scénarios évalués, du meilleur score de groupe au moins bon. */
  scenarios: {
    id: string
    label: string
    groupScore: number
    status: StatutFiltre
    /** Satisfaction de chaque participant, par identifiant. */
    scores: Record<string, number>
  }[]
  meta: {
    totalScenarios: number
    nonDominatedCount: number
    dominatedCount: number
    best: number
    cutoff: number
    marginUsed: number
    marginWasExtended: boolean
    isDirectWinner: boolean
    message: string
    eliminatedForBudgetCount: number
  }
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
    // UserScenarioUtility ne contient aucun profil : poids, détail par activité
    // et distance de la personne, pour l'écran du filtre qu'elle seule voit.
    perUser: s.perUser.map(u => ({ ...u })),
  }
}

/** La forme figée d'un calcul, qu'elle soit ensuite stockée ou servie telle quelle. */
export function figerCalcul(result: ParetoResult, totalScenarios: number): Omit<FinalistesFiges, 'frozenAt'> {
  const finalIds = new Set(result.finalists.map(f => f.scenario.id))
  const nonDomines = new Set(result.nonDominated.map(s => s.scenario.id))
  return {
    // Votants : les participants du premier finaliste, comme le faisait la route du vote.
    voterIds: result.finalists[0]?.scenario.activeUsers.map(u => u.userId) ?? [],
    finalists: result.finalists.map(figerFinaliste),
    evaluation: {
      scenarios: [...result.scored]
        .sort((a, b) => b.groupScore - a.groupScore)
        .map(s => ({
          id: s.scenario.id,
          label: s.scenario.activities.map(a => a.name).join(' + '),
          groupScore: s.groupScore,
          status: finalIds.has(s.scenario.id) ? 'finalist' as const
            : nonDomines.has(s.scenario.id) ? 'belowCutoff' as const
            : 'dominated' as const,
          scores: Object.fromEntries(s.perUser.map(u => [u.userId, u.uPrime])),
        })),
      meta: {
        totalScenarios,
        nonDominatedCount: result.nonDominated.length,
        dominatedCount: result.dominatedCount,
        best: result.best,
        cutoff: result.cutoff,
        marginUsed: result.marginUsed,
        marginWasExtended: result.marginWasExtended,
        isDirectWinner: result.isDirectWinner,
        message: result.message,
        eliminatedForBudgetCount: result.eliminatedForBudget.length,
      },
    },
  }
}

/**
 * Fige le filtre d'un événement. Par défaut, remplace la version existante :
 * c'est le cas à la validation des scénarios, chaque tour repartant de zéro.
 */
export async function figerFiltre(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  adminSupabase: any,
  eventId: string,
  result: ParetoResult,
  totalScenarios: number,
  // Sans écraser une version déjà figée : pour les événements validés avant
  // cette règle, figés au premier passage. Le premier qui écrit fait foi.
  options: { seulementSiAbsent?: boolean } = {},
): Promise<void> {
  const fige = figerCalcul(result, totalScenarios)
  const { error } = await adminSupabase.from('vote_finalists').upsert(
    {
      event_id: eventId,
      voter_ids: fige.voterIds,
      finalists: fige.finalists,
      evaluation: fige.evaluation,
      frozen_at: new Date().toISOString(),
    },
    { onConflict: 'event_id', ignoreDuplicates: options.seulementSiAbsent === true },
  )
  if (error) throw new Error(`Impossible de figer le filtre : ${error.message}`)
}

export async function lireFinalistes(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  adminSupabase: any,
  eventId: string,
): Promise<FinalistesFiges | null> {
  const { data, error } = await adminSupabase
    .from('vote_finalists')
    .select('voter_ids, finalists, evaluation, frozen_at')
    .eq('event_id', eventId)
    .maybeSingle()
  if (error) throw new Error(`Impossible de lire le filtre figé : ${error.message}`)
  if (!data) return null
  return {
    voterIds: data.voter_ids ?? [],
    finalists: data.finalists ?? [],
    evaluation: data.evaluation ?? null,
    frozenAt: data.frozen_at,
  }
}

/** Retour aux activités : le prochain tour figera les siens. */
export async function oublierFinalistes(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  adminSupabase: any,
  eventId: string,
): Promise<void> {
  const { error } = await adminSupabase.from('vote_finalists').delete().eq('event_id', eventId)
  if (error) throw new Error(`Impossible d'effacer le filtre figé : ${error.message}`)
}
