// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import type { ActiviteScenario, EtapeScenario } from './scenarios'

/**
 * Phase 5 — le filtre d'équité.
 *
 * Le moteur calcule la satisfaction de chacun pour chaque scénario, pondérée
 * par son coefficient d'équité (Rᵢ), puis :
 *  — écarte les scénarios dominés : un autre fait au moins aussi bien pour
 *    tout le monde, et mieux pour quelqu'un ;
 *  — garde les finalistes proches du meilleur score du groupe (marge de 10 %,
 *    élargie si besoin pour qu'un vote reste possible, jusqu'à 50 %).
 * S'il ne reste qu'un finaliste, il gagne directement ; sinon le groupe vote.
 *
 * Le calcul est fait une seule fois, à la validation des scénarios, et figé :
 * personne ne voit de score avant, et modifier ses préférences après ne change
 * plus rien. N'importe quel participant peut ensuite ouvrir le vote (ou
 * retenir le seul finaliste) : ce pas ne choisit rien, le résultat du filtre
 * est entièrement déterminé.
 *
 * La route ne renvoie que MA satisfaction détaillée : jamais celle des autres.
 */

export const PHASE_FILTRE = 5

export interface DetailActivite {
  activityId: string
  name: string
  /** Appréciation du type d'activité. */
  fA: number
  /** Adéquation de l'ambiance au niveau social souhaité. */
  fO: number
  /** Note héritée du type parent, jamais confirmée pour ce sous-type. */
  fAInherited: boolean
  weighted: number
  centered: number
}

export interface MaSatisfaction {
  value: number
  fB: number
  fS: number
  fD: number
  totalKm: number | null
  uActivities: number
  /** Coefficient d'équité appliqué à ce calcul. */
  ri: number
  weights: { activity: number; schedule: number; distance: number; budget: number; social: number }
  perActivity: DetailActivite[]
  probability: number | null
  availStatus: string
  /** Poids dans le score du groupe : réduit par une disponibilité conditionnelle. */
  weight: number
}

export interface Finaliste {
  id: string
  date: string
  dayLabel: string
  activities: ActiviteScenario[]
  timeline: EtapeScenario[]
  windowStart: number
  windowEnd: number
  totalCost: number
  totalTimeMinutes: number
  totalWaitMinutes: number
  participantCount: number
  groupScore: number
  myUtility: MaSatisfaction | null
}

export type StatutScenario = 'finalist' | 'dominated' | 'belowCutoff'

export interface ScenarioEvalue {
  id: string
  label: string
  groupScore: number
  myScore: number | null
  status: StatutScenario
}

export interface DonneesFiltre {
  evenement: { id: string; name: string; phase: number; createdBy: string }
  /** Tous les scénarios évalués, du meilleur score de groupe au moins bon. */
  scenarios: ScenarioEvalue[]
  /** Triés du meilleur score de groupe au moins bon. */
  finalistes: Finaliste[]
  meta: {
    totalScenarios: number
    nonDominatedCount: number
    dominatedCount: number
    best: number
    cutoff: number
    /** En pourcentage : 10, puis 15, 20… si elle a dû être élargie. */
    marginUsed: number
    marginWasExtended: boolean
    isDirectWinner: boolean
    message: string
    eliminatedForBudgetCount: number
  }
  budget: { amount: number | null; overrunPct: number | null; visible: boolean } | null
  monRi: { perGroup: { groupId: string; groupName: string; ri: number }[]; global: number }
  utilisateurCourant: string
  /** Moment où les chiffres ont été figés (validation des scénarios). */
  figeLe: string | null
  /** Événement validé avant que le filtre ne soit figé : chiffres recalculés aujourd'hui. */
  recalcule: boolean
  /** Je peux ouvrir le vote, ou retenir le seul finaliste. */
  peutPoursuivre: boolean
  /** Aucun finaliste et je suis l'organisateur : je peux rouvrir les activités. */
  peutRevenir: boolean
}

export async function chargerFiltre(evenementId: string): Promise<DonneesFiltre> {
  const reponse = await fetch(`/api/events/${evenementId}/pareto`)
  const d = await reponse.json().catch(() => ({}))
  if (!reponse.ok) {
    throw new Error(
      reponse.status === 401 ? 'Votre session a expiré. Reconnectez-vous.'
      : reponse.status === 404 ? 'Cet événement est introuvable.'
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
    scenarios: d.allScenarios ?? [],
    finalistes: d.finalists ?? [],
    meta: d.meta,
    budget: d.organizerBudget ?? null,
    monRi: d.myRiBreakdown ?? { perGroup: [], global: 1 },
    utilisateurCourant: d.currentUserId,
    figeLe: d.frozenAt ?? null,
    recalcule: d.recomputed === true,
    peutPoursuivre: d.canProceed === true,
    peutRevenir: d.canRevert === true,
  }
}

/**
 * Fait avancer l'événement après le filtre.
 *
 * Un gagnant direct est enregistré tout de suite et l'événement se termine
 * (phase 7) : sa satisfaction entre dans l'historique d'équité de chacun.
 * Sinon le vote s'ouvre (phase 6). Dans les deux cas, pour tout le monde.
 */
export async function poursuivreApresFiltre(
  evenementId: string,
  gagnantDirect: { id: string } | null,
): Promise<number> {
  const reponse = await fetch(`/api/events/${evenementId}/pareto`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'proceed',
      isDirectWinner: gagnantDirect !== null,
      winningScenarioId: gagnantDirect?.id,
    }),
  })
  const d = await reponse.json().catch(() => ({}))
  if (!reponse.ok) {
    throw new Error(d.error ?? `Le serveur a répondu ${reponse.status}.`)
  }
  if (d.ok !== true) {
    throw new Error('Réponse inattendue du serveur : l\u2019événement n\u2019a pas avancé.')
  }
  return d.phase
}

/** 0.724 → « 72 % ». */
export function pourcent(v: number): string {
  return `${Math.round(v * 100)} %`
}
