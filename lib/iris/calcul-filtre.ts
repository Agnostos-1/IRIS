// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import { generateEventScenarios, type DBActivity, type DBAvailability, type DBUser, type DateObj } from './scenario-engine'
import { computeFairnessCoefficients, computeParetoResult, type ParetoResult } from './pareto-engine'

/**
 * Le calcul du filtre d'équité pour un événement, tel que l'état de la base le
 * donne à cet instant : scénarios, satisfaction de chacun (Rᵢ compris),
 * dominance, finalistes.
 *
 * Il ne sert plus qu'une fois par tour, à la validation des scénarios, où son
 * résultat est figé (voir vote-finalists.ts) — et, pour les événements validés
 * avant cette règle, à défaut de version figée.
 */
export interface CalculFiltre {
  result: ParetoResult
  totalScenarios: number
  effectiveGroupIds: string[]
  /** Mode « l'organisateur finance tout » : le budget global filtre les scénarios. */
  budgetGlobal: { amount: number; overrunPct: number } | null
}

export interface EvenementPourFiltre {
  id: string
  proposed_dates: unknown
  group_id?: string | null
  group_ids: string[] | null
  budget_global: number | null
  budget_overrun_pct: number | null
  invited_member_ids: string[] | null
  selected_date: unknown
}

export const COLONNES_FILTRE =
  'id, proposed_dates, group_id, group_ids, budget_global, budget_overrun_pct, invited_member_ids, selected_date'

export async function calculerFiltre(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  adminSupabase: any,
  event: EvenementPourFiltre,
): Promise<CalculFiltre> {
  const eventId = event.id
  const { data: activities } = await adminSupabase.from('activities').select('*').eq('event_id', eventId)

  const groupIds: string[] = event.group_ids ?? []
  const { data: groupMembers } = groupIds.length > 0
    ? await adminSupabase.from('group_members').select('user_id').in('group_id', groupIds)
    : { data: [] }
  const baseMemberIds: string[] = event.invited_member_ids?.length
    ? event.invited_member_ids
    : [...new Set(((groupMembers ?? []) as { user_id: string }[]).map(m => m.user_id))]

  // Ajoute les « extras » invités uniquement par lien, sans groupe, ayant répondu.
  const { data: extraAvailRows } = await adminSupabase
    .from('availabilities')
    .select('user_id')
    .eq('event_id', eventId)
    .neq('date', '1970-01-01')
  const extraIds = [...new Set(((extraAvailRows ?? []) as { user_id: string }[]).map(r => r.user_id))]
    .filter(uid => !baseMemberIds.includes(uid))
  const memberIds = [...baseMemberIds, ...extraIds]

  const { data: profiles } = memberIds.length > 0
    ? await adminSupabase
        .from('users')
        .select('id, display_name, home_lat, home_lng, transport, distance_max, budget, social_level, weights, hard_constraints, activity_prefs')
        .in('id', memberIds)
    : { data: [] }

  const { data: availabilities } = memberIds.length > 0
    ? await adminSupabase
        .from('availabilities')
        .select('user_id, date, status, probability, slot_start, slot_end, budget_personal, start_lat, start_lng, constraint_overrides')
        .eq('event_id', eventId)
        .in('user_id', memberIds)
    : { data: [] }

  const lignes = (availabilities ?? []) as (DBAvailability & { start_lat: number | null; start_lng: number | null })[]
  const avails = lignes.filter(a => a.date !== '1970-01-01') as DBAvailability[]

  // Adresse de départ alternative pour CET événement, si renseignée — remplace celle
  // du profil pour le calcul de distance, sans jamais modifier le profil permanent.
  const startOverrideByUser = new Map<string, { lat: number; lng: number }>()
  for (const row of lignes) {
    if (row.start_lat != null && row.start_lng != null) {
      startOverrideByUser.set(row.user_id, { lat: row.start_lat, lng: row.start_lng })
    }
  }
  const users = ((profiles ?? []) as DBUser[]).map(p => {
    const override = startOverrideByUser.get(p.id)
    return override ? { ...p, home_lat: override.lat, home_lng: override.lng } : p
  }) as DBUser[]

  const selectedDate = event.selected_date as DateObj | null
  const rawDates: DateObj[] = selectedDate
    ? [selectedDate]
    : Array.isArray(event.proposed_dates)
      ? (event.proposed_dates as (string | DateObj)[]).map(d => typeof d === 'string' ? { date: d } : d)
      : []

  const { scenarios } = (activities ?? []).length > 0
    ? generateEventScenarios({
        rawDates,
        activities: activities as DBActivity[],
        users,
        avails,
        budgetGlobal: event.budget_global,
      })
    : { scenarios: [] }

  const effectiveGroupIds = groupIds.length ? groupIds : (event.group_id ? [event.group_id] : [])
  const riMap = await computeFairnessCoefficients(adminSupabase, effectiveGroupIds, memberIds)
  const budgetGlobal = event.budget_global != null
    ? { amount: event.budget_global, overrunPct: event.budget_overrun_pct ?? 0 }
    : null
  const result = computeParetoResult(scenarios, riMap, budgetGlobal)
  if (scenarios.length === 0) {
    // Le message du moteur parlerait d'une marge élargie : il n'y a rien à filtrer.
    result.message = 'Aucun scénario possible avec ces activités : rouvrez les activités pour en proposer d\u2019autres.'
  }

  return { result, totalScenarios: scenarios.length, effectiveGroupIds, budgetGlobal }
}
