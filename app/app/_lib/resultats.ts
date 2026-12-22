// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import type { ActiviteScenario, EtapeScenario } from './scenarios'

/**
 * Phase 7 — les résultats.
 *
 * La route renvoie le scénario retenu tel qu'il a été enregistré à la
 * conclusion (photographie : il ne bouge plus), MA satisfaction seulement,
 * la façon dont il a été choisi (direct, Condorcet ou Borda) et l'effet sur
 * mon coefficient d'équité : celui qui a servi à ce résultat, et celui qui
 * s'appliquera au prochain événement, une fois cet événement entré dans
 * l'historique.
 *
 * Si le vote a désigné « aucun de ces scénarios », il n'y a pas de gagnant :
 * l'événement est revenu aux activités, et seul le détail du vote existe.
 */

export const PHASE_TERMINE = 7

/** Identifiant de l'option « aucun de ces scénarios » dans le vote. */
const AUCUN = 'NONE'

export type MethodeVote = 'direct' | 'condorcet' | 'borda'

export interface ScenarioRetenu {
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
  groupScore: number
}

export interface ClassementVote {
  id: string
  label: string
  wins: number
  losses: number
  ties: number
}

export interface LigneDuels {
  id: string
  label: string
  against: { id: string; label: string; count: number; opponentCount: number; won: boolean }[]
}

export interface DetailVote {
  /** Du vainqueur au dernier. */
  classement: ClassementVote[]
  matrice: LigneDuels[]
}

export interface Equite {
  /** Moyenne des coefficients appliqués à ce résultat. */
  applique: { moyenne: number; tousNeutres: boolean }
  /** Ce qui s'appliquera au prochain événement. */
  misAJour: { moi: number; moyenne: number; tousNeutres: boolean }
  parGroupe: { groupId: string; groupName: string; avant: number; apres: number }[]
  global: { avant: number; apres: number }
}

export type DonneesResultats =
  | {
      issue: 'scenario'
      evenement: { id: string; name: string; createdBy: string }
      scenario: ScenarioRetenu
      /** Null si je ne participais pas : ni satisfaction, ni historique. */
      maSatisfaction: { value: number; ri: number; fB: number; fS: number; fD: number } | null
      /** Ce à quoi le coefficient d'équité compare chaque satisfaction. */
      mediane: number | null
      nbParticipants: number
      equite: Equite
      methode: MethodeVote | null
      vote: DetailVote | null
    }
  | {
      issue: 'aucun'
      evenement: { id: string; name: string; createdBy: string }
      methode: MethodeVote | null
      vote: DetailVote | null
    }

export async function chargerResultats(evenementId: string): Promise<DonneesResultats> {
  const reponse = await fetch(`/api/events/${evenementId}/results`)
  const d = await reponse.json().catch(() => ({}))
  if (!reponse.ok) {
    throw new Error(
      reponse.status === 401 ? 'Votre session a expiré. Reconnectez-vous.'
      : reponse.status === 404 ? 'Cet événement est introuvable.'
      : d.error ?? `Le serveur a répondu ${reponse.status}.`
    )
  }
  const evenement = { id: d.event.id, name: d.event.name, createdBy: d.event.created_by }
  const vote: DetailVote | null = d.condorcetSummary
    ? { classement: d.condorcetSummary.ranking ?? [], matrice: d.condorcetSummary.matrix ?? [] }
    : null
  const methode: MethodeVote | null = d.voteMethod ?? null

  if (d.outcome === 'none') return { issue: 'aucun', evenement, methode, vote }

  const c = d.compensation
  return {
    issue: 'scenario',
    evenement,
    scenario: d.winningScenario,
    maSatisfaction: d.myUtility ?? null,
    mediane: d.medianUtility ?? null,
    nbParticipants: d.participantCount ?? 0,
    equite: {
      applique: { moyenne: c.applied.averageRi, tousNeutres: c.applied.allNeutral },
      misAJour: { moi: c.updated.myRi, moyenne: c.updated.averageRi, tousNeutres: c.updated.allNeutral },
      parGroupe: (c.perGroup ?? []).map((g: { groupId: string; groupName: string; before: number; after: number }) => ({
        groupId: g.groupId, groupName: g.groupName, avant: g.before, apres: g.after,
      })),
      global: { avant: c.global.before, apres: c.global.after },
    },
    methode,
    vote,
  }
}

/** Libellé d'un candidat du vote : « aucun » a son propre intitulé. */
export function libelleCandidat(id: string, label: string): string {
  return id === AUCUN ? 'Aucun de ces scénarios' : label
}

export function estAucun(id: string): boolean {
  return id === AUCUN
}

export interface Duel {
  a: { id: string; label: string; voix: number }
  b: { id: string; label: string; voix: number }
  /** Null en cas d'égalité. */
  gagnant: 'a' | 'b' | null
}

/**
 * Chaque duel une seule fois, à partir de la matrice.
 *
 * La matrice du site répète chaque paire dans les deux sens : un tableau
 * qui se lit en largeur, impossible à suivre sur un téléphone. Ici, une
 * ligne par paire, dans l'ordre du classement.
 */
export function duelsUniques(vote: DetailVote): Duel[] {
  const rang = new Map(vote.classement.map((c, i) => [c.id, i]))
  const parRang = (x: { id: string }, y: { id: string }) => (rang.get(x.id) ?? 99) - (rang.get(y.id) ?? 99)
  const lignes = [...vote.matrice].sort(parRang)
  const vus = new Set<string>()
  const duels: Duel[] = []
  for (const ligne of lignes) {
    for (const adversaire of [...ligne.against].sort(parRang)) {
      const cle = [ligne.id, adversaire.id].sort().join('|')
      if (vus.has(cle)) continue
      vus.add(cle)
      const a = { id: ligne.id, label: libelleCandidat(ligne.id, ligne.label), voix: adversaire.count }
      const b = { id: adversaire.id, label: libelleCandidat(adversaire.id, adversaire.label), voix: adversaire.opponentCount }
      duels.push({ a, b, gagnant: a.voix > b.voix ? 'a' : a.voix < b.voix ? 'b' : null })
    }
  }
  return duels
}

/** Comment le résultat a été obtenu, en une phrase. */
export function phraseMethode(methode: MethodeVote | null, issue: 'scenario' | 'aucun'): string | null {
  if (methode === 'direct') {
    return 'Un seul scénario restait après le filtre d\u2019équité : il a été retenu directement, sans vote.'
  }
  if (methode === 'condorcet') {
    return issue === 'aucun'
      ? '« Aucun de ces scénarios » a battu chaque scénario en duel direct (méthode de Condorcet).'
      : 'Ce scénario a battu chacun des autres en duel direct (méthode de Condorcet) : face à n\u2019importe quelle autre option, une majorité le préférait.'
  }
  if (methode === 'borda') {
    return 'Aucune option ne battait toutes les autres en duel direct. Le classement a été départagé par points : chaque place dans le classement de chacun en rapporte un de plus que la suivante.'
  }
  return null
}

/**
 * Un coefficient tel qu'on l'affiche, à deux décimales. Les comparaisons se
 * font sur cette valeur : 1,001 s'affiche « 1,00 » et doit se lire comme neutre.
 */
export function coefficientAffiche(v: number): number {
  return Math.round(v * 100) / 100
}

/** Le coefficient a-t-il, à l'affichage, changé quelque chose ? */
export function estNeutre(ri: number): boolean {
  return coefficientAffiche(ri) === 1
}

/** Ce que le coefficient appliqué a changé pour moi. */
export function phraseCoefficient(ri: number): string {
  if (estNeutre(ri)) return 'Aucune compensation ne vous a été appliquée pour ce résultat : coefficient neutre (1,00).'
  const valeur = ri.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return ri > 1
    ? `Un coefficient d\u2019équité de ${valeur} a été appliqué en votre faveur pour ce résultat.`
    : `Un coefficient d\u2019équité de ${valeur} a été appliqué pour ce résultat, en légère faveur des autres.`
}

export type Tendance = 'hausse' | 'baisse' | 'stable'

export function tendance(avant: number, apres: number): Tendance {
  const a = coefficientAffiche(avant), b = coefficientAffiche(apres)
  return b > a ? 'hausse' : b < a ? 'baisse' : 'stable'
}
