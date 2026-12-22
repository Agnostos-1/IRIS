// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

/**
 * Phase 4 — les scénarios faisables.
 *
 * Le moteur combine les activités qui tiennent ensemble dans la fenêtre de la
 * date retenue. À ce stade, aucun score : la liste montre seulement ce qui est
 * possible, et l'organisateur la valide avant le filtre d'équité, ou revient
 * aux activités pour la corriger. L'ordre de la liste est celui de la
 * génération, pas un classement.
 */

export const PHASE_SCENARIOS = 4

export interface ActiviteScenario {
  id: string
  name: string
  type: string
  duration: number
  cost: number
  address: string | null
}

export interface EtapeScenario {
  actId: string
  /** Minutes depuis minuit. */
  start: number
  end: number
  /** Trajet et transition avant l'activité, en minutes. */
  travelBefore: number
  /** Attente avant l'ouverture de l'activité, en minutes. */
  waitBefore: number
}

export interface Scenario {
  id: string
  date: string
  dayLabel: string
  activityNames: string[]
  activities: ActiviteScenario[]
  timeline: EtapeScenario[]
  windowStart: number
  windowEnd: number
  totalCost: number
  totalTimeMinutes: number
  totalWaitMinutes: number
  participantCount: number
  /** Coût total au-delà du plafond de l'organisateur, calculé par le serveur. */
  exceedsBudget?: boolean
}

export interface ActiviteEcartee {
  id: string
  name: string
  reason: string
  date: string
}

export interface BudgetOrganisateur {
  /** null quand l'organisateur a masqué le montant. */
  amount: number | null
  overrunPct: number | null
  /**
   * Plafond dépassement compris ; null quand le montant est masqué (sauf pour
   * l'organisateur), le serveur signalant alors le dépassement scénario par
   * scénario.
   */
  limit: number | null
  visible: boolean
}

export interface DonneesScenarios {
  evenement: { id: string; name: string; phase: number; createdBy: string }
  scenarios: Scenario[]
  activitesEcartees: ActiviteEcartee[]
  nbParticipants: number
  nbActivites: number
  utilisateurCourant: string
  budget: BudgetOrganisateur | null
}

export async function chargerScenarios(evenementId: string): Promise<DonneesScenarios> {
  const reponse = await fetch(`/api/events/${evenementId}/scenarios`)
  const d = await reponse.json().catch(() => ({}))
  if (!reponse.ok) {
    throw new Error(
      reponse.status === 401 ? 'Ta session a expiré. Reconnecte-toi.'
      : reponse.status === 404 ? 'Cet événement est introuvable.'
      // 400 : aucune activité proposée, le message du serveur le dit.
      : d.error ?? `Le serveur a répondu ${reponse.status}.`
    )
  }
  return {
    evenement: {
      id: d.event.id,
      name: d.event.name,
      phase: d.event.phase,
      createdBy: d.event.created_by,
    },
    scenarios: d.scenarios ?? [],
    activitesEcartees: d.eliminatedActivities ?? [],
    nbParticipants: d.participantCount ?? 0,
    nbActivites: d.activityCount ?? 0,
    utilisateurCourant: d.currentUserId,
    budget: d.organizerBudget ?? null,
  }
}

async function changerPhase(evenementId: string, action: 'close_phase4' | 'revert_to_activities') {
  const reponse = await fetch(`/api/events/${evenementId}/scenarios`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action }),
  })
  if (!reponse.ok) {
    const d = await reponse.json().catch(() => ({}))
    throw new Error(
      reponse.status === 403 ? "Seul l'organisateur peut faire avancer l'événement."
      : d.error ?? `Le serveur a répondu ${reponse.status}.`
    )
  }
}

/** Valide la liste : l'événement passe au filtre d'équité (phase 5). */
export function validerScenarios(evenementId: string): Promise<void> {
  return changerPhase(evenementId, 'close_phase4')
}

/** Rouvre les activités (phase 3) pour corriger la liste. */
export function revenirAuxActivites(evenementId: string): Promise<void> {
  return changerPhase(evenementId, 'revert_to_activities')
}

/** 615 → « 10h15 ». */
export function minutesVersHeure(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24
  const m = minutes % 60
  return `${String(h).padStart(2, '0')}h${String(m).padStart(2, '0')}`
}

/**
 * Coût réel pour le groupe comparé au plafond de l'organisateur.
 *
 * Le coût affiché est par personne ; le plafond porte sur le total. Le
 * signalement doit donc multiplier par le nombre de participants, comme le
 * fait le site.
 */
export function depasseBudget(scenario: Scenario, budget: BudgetOrganisateur | null): boolean {
  if (!budget) return false
  if (scenario.exceedsBudget !== undefined) return scenario.exceedsBudget
  return budget.limit != null && scenario.totalCost * scenario.participantCount > budget.limit
}
