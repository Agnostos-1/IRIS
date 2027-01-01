// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { refusAcces } from '@/lib/iris/acces-evenement'
import { NextResponse } from 'next/server'
import { prevenirApresReponse } from '@/lib/notifications/evenement'
import { computeFairnessBreakdown, persistWinningScenario, TransitionDejaFaite } from '@/lib/iris/pareto-engine'
import { calculerFiltre, COLONNES_FILTRE } from '@/lib/iris/calcul-filtre'
import { figerCalcul, figerFiltre, lireFinalistes, type FinalistesFiges } from '@/lib/iris/vote-finalists'

/*
 * Le filtre d'équité suit une règle simple : personne ne voit les scores tant
 * que la liste des scénarios n'est pas arrêtée, et une fois qu'ils sont
 * visibles, on ne revient plus en arrière (sauf s'il ne reste aucun finaliste).
 *
 *  — Avant la validation des scénarios (phase < 5) : aucun score n'est servi.
 *    Sinon, l'organisateur pourrait regarder les scores, puis rouvrir les
 *    activités parce qu'ils ne lui plaisent pas.
 *  — À la validation, le calcul est figé (route scenarios) : cet écran, le vote
 *    et l'historique d'équité partent de cette version. Modifier ses
 *    préférences après avoir vu ses scores ne change plus rien.
 *  — La suite (ouvrir le vote, ou retenir le seul finaliste) ne choisit rien :
 *    le résultat du filtre est entièrement déterminé. N'importe quel
 *    participant peut donc la déclencher ; la réserver à l'organisateur lui
 *    donnait seulement le pouvoir de retarder ou de bloquer.
 */

const PHASE_FILTRE = 5

type Evenement = {
  id: string
  name: string
  phase: number
  created_by: string
  budget_visible: boolean | null
  budget_global: number | null
  budget_overrun_pct: number | null
  group_id: string | null
  group_ids: string[] | null
  proposed_dates: unknown
  invited_member_ids: string[] | null
  selected_date: unknown
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function chargerEvenement(adminSupabase: any, eventId: string): Promise<Evenement | null> {
  const { data } = await adminSupabase
    .from('events')
    .select(`${COLONNES_FILTRE}, name, phase, created_by, budget_visible`)
    .eq('id', eventId)
    .single()
  return data ?? null
}

/**
 * Le filtre figé de l'événement. En phase 5, un événement validé avant cette
 * règle n'en a pas encore : il est figé au premier passage, sans écraser.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function filtreFige(adminSupabase: any, event: Evenement): Promise<FinalistesFiges | null> {
  const fige = await lireFinalistes(adminSupabase, event.id)
  if (fige?.evaluation || event.phase !== PHASE_FILTRE) return fige
  const { result, totalScenarios } = await calculerFiltre(adminSupabase, event)
  // Une version incomplète (figée par l'ancienne règle) est remplacée ; sinon
  // le premier qui écrit fait foi.
  await figerFiltre(adminSupabase, event.id, result, totalScenarios, { seulementSiAbsent: !fige })
  return lireFinalistes(adminSupabase, event.id)
}

/** Ouvrir le vote ou retenir le scénario : l'organisateur ou un participant figé. */
function peutPoursuivre(event: Evenement, fige: FinalistesFiges | null, userId: string): boolean {
  return event.created_by === userId || (fige?.voterIds.includes(userId) ?? false)
}

// ─── GET /api/events/[id]/pareto ──────────────────────────────────────────────

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: eventId } = await params
  const supabase        = await createClient()
  const adminSupabase   = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  const refus = await refusAcces(adminSupabase, eventId, user)
  if (refus) return refus

  const event = await chargerEvenement(adminSupabase, eventId)
  if (!event) return NextResponse.json({ error: 'Événement introuvable' }, { status: 404 })

  if (event.phase < PHASE_FILTRE) {
    return NextResponse.json({
      error: 'Les scores seront visibles une fois la liste des scénarios validée. Personne ne les voit avant, organisateur compris.',
    }, { status: 409 })
  }

  let fige: FinalistesFiges | null
  try {
    fige = await filtreFige(adminSupabase, event)
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Filtre introuvable.' }, { status: 500 })
  }

  // Vote ouvert ou événement terminé avant cette règle : pas de version figée
  // complète, on recalcule — et l'écran le signale.
  let donnees: Omit<FinalistesFiges, 'frozenAt'>
  let recalcule = false
  if (fige?.evaluation) {
    donnees = fige
  } else {
    const { result, totalScenarios } = await calculerFiltre(adminSupabase, event)
    donnees = figerCalcul(result, totalScenarios)
    recalcule = true
  }
  const evaluation = donnees.evaluation!
  const myId = user.id

  // Détail par groupe de MON Rᵢ actuel — pour ne pas laisser « coefficient
  // combiné » dans le flou quand on appartient à plusieurs groupes. Celui
  // appliqué au calcul figé est dans le détail de chaque finaliste.
  const effectiveGroupIds = event.group_ids?.length ? event.group_ids : (event.group_id ? [event.group_id] : [])
  const { data: myGroupMembershipsForRi } = effectiveGroupIds.length > 0
    ? await adminSupabase.from('group_members').select('group_id, groups(id, name)').eq('user_id', myId).in('group_id', effectiveGroupIds)
    : { data: [] }
  const myGroupsForRi = ((myGroupMembershipsForRi ?? []) as unknown as
    { group_id: string; groups: { id: string; name: string } | null }[])
    .map(m => m.groups)
    .filter((g): g is { id: string; name: string } => !!g)
  const myRiPerGroup = await Promise.all(myGroupsForRi.map(async g => {
    const b = await computeFairnessBreakdown(adminSupabase, myId, g.id)
    return { groupId: g.id, groupName: g.name, ri: parseFloat((b.riGroup ?? 1.0).toFixed(3)) }
  }))
  const myGlobalBreakdown = await computeFairnessBreakdown(adminSupabase, myId, null)
  const myRiBreakdown = { perGroup: myRiPerGroup, global: parseFloat(myGlobalBreakdown.riGlobal.toFixed(3)) }

  // Jamais la satisfaction d'un autre : seulement la mienne et celle du groupe.
  const allScenariosLight = evaluation.scenarios.map(s => ({
    id:         s.id,
    label:      s.label,
    groupScore: s.groupScore,
    myScore:    s.scores[myId] ?? null,
    status:     s.status,
  }))

  const myFinalists = donnees.finalists.map(({ scenario, perUser, groupScore }) => {
    const mine = perUser.find(u => u.userId === myId)
    return {
      id:               scenario.id,
      date:             scenario.date,
      dayLabel:         scenario.dayLabel,
      activities:       scenario.activities,
      timeline:         scenario.timeline,
      windowStart:      scenario.windowStart,
      windowEnd:        scenario.windowEnd,
      totalCost:        scenario.totalCost,
      totalTimeMinutes: scenario.totalTimeMinutes,
      totalWaitMinutes: scenario.totalWaitMinutes,
      participantCount: perUser.length,
      groupScore,
      myUtility: mine ? {
        value:          mine.uPrime,
        fB:             mine.fB,
        fS:             mine.fS,
        fD:             mine.fD,
        totalKm:        mine.totalKm ?? null,
        ri:             mine.ri,
        weight:         mine.weight,
        probability:    mine.probability ?? null,
        availStatus:    mine.availStatus,
        uActivities:    mine.uActivities,
        scheduleDetail: mine.scheduleDetail,
        weights:        mine.weights,
        perActivity:    mine.perActivity ?? [],
      } : null,
    }
  })

  const nbFinalistes = donnees.finalists.length
  const enCours = event.phase === PHASE_FILTRE
  const budgetGlobal = event.budget_global != null

  return NextResponse.json({
    event: { id: event.id, name: event.name, phase: event.phase, created_by: event.created_by },
    allScenarios: allScenariosLight,
    finalists:    myFinalists,
    meta:         evaluation.meta,
    organizerBudget: budgetGlobal ? {
      amount:     event.budget_visible !== false ? event.budget_global : null,
      overrunPct: event.budget_visible !== false ? (event.budget_overrun_pct ?? 0) : null,
      visible:    event.budget_visible !== false,
    } : null,
    myRiBreakdown,
    // Chiffres arrêtés à la validation des scénarios, ou recalculés aujourd'hui.
    frozenAt:  recalcule ? null : fige?.frozenAt ?? null,
    recomputed: recalcule,
    canProceed: enCours && nbFinalistes > 0 && peutPoursuivre(event, fige, myId),
    // Sans finaliste, seule issue : rouvrir les activités (route scenarios).
    canRevert:  enCours && nbFinalistes === 0 && event.created_by === myId,
    currentUserId: user.id,
  })
}

// ─── PATCH /api/events/[id]/pareto ────────────────────────────────────────────

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: eventId } = await params
  const supabase        = await createClient()
  const adminSupabase   = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })

  const body = await req.json()
  if (body.action !== 'proceed') return NextResponse.json({ error: 'Action non reconnue' }, { status: 400 })

  const event = await chargerEvenement(adminSupabase, eventId)
  if (!event) return NextResponse.json({ error: 'Introuvable' }, { status: 404 })

  // Seulement depuis le filtre. Sans ce contrôle, une page restée ouverte
  // relançait un vote déjà ouvert, ou concluait une seconde fois un événement
  // terminé (historique d'équité écrit en double).
  if (event.phase !== PHASE_FILTRE) {
    return NextResponse.json({ error: refusHorsFiltre(event.phase) }, { status: 409 })
  }

  let fige: FinalistesFiges | null
  try {
    fige = await filtreFige(adminSupabase, event)
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Filtre introuvable.' }, { status: 500 })
  }
  if (!fige) return NextResponse.json({ error: 'Filtre introuvable. Recharge la page.' }, { status: 500 })

  if (!peutPoursuivre(event, fige, user.id)) {
    return NextResponse.json({ error: 'Seuls les participants de l\u2019événement peuvent ouvrir le vote ou retenir le scénario.' }, { status: 403 })
  }

  const finalistes = fige.finalists
  if (finalistes.length === 0) {
    return NextResponse.json({ error: 'Aucun finaliste : il n\u2019y a rien à voter. L\u2019organisateur peut rouvrir les activités.' }, { status: 409 })
  }

  // Le client dit « gagnant direct » ou « vote » d'après SA page : on suit la
  // version figée, la même pour tout le monde.
  if (body.isDirectWinner) {
    if (finalistes.length !== 1) {
      return NextResponse.json({ error: 'Il y a plusieurs finalistes : recharge la page pour ouvrir le vote.' }, { status: 409 })
    }
    const effectiveGroupIds = event.group_ids?.length ? event.group_ids : (event.group_id ? [event.group_id] : [])
    try {
      await persistWinningScenario(adminSupabase, eventId, effectiveGroupIds, finalistes[0], { method: 'direct' }, { expectedPhase: PHASE_FILTRE })
    } catch (e) {
      if (e instanceof TransitionDejaFaite) return NextResponse.json({ error: e.message }, { status: 409 })
      const message = e instanceof Error ? e.message : 'Erreur lors de l\'enregistrement du résultat.'
      return NextResponse.json({ error: message }, { status: 500 })
    }
    prevenirApresReponse(adminSupabase, eventId, {
      nom: 'resultat', activites: finalistes[0].scenario.activities.map(a => a.name),
    }, user.id)
    return NextResponse.json({ ok: true, phase: 7 })
  }

  if (finalistes.length === 1) {
    return NextResponse.json({ error: 'Il ne reste qu\u2019un finaliste : recharge la page pour le retenir directement.' }, { status: 409 })
  }

  // Conditionnée à la phase dans la même requête : deux clics simultanés
  // n'ouvrent le vote qu'une fois.
  const { data: ouvert, error } = await adminSupabase
    .from('events')
    .update({ phase: 6, vote_started_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('id', eventId)
    .eq('phase', PHASE_FILTRE)
    .select('id')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!ouvert?.length) return NextResponse.json({ error: 'L\u2019événement a avancé entre-temps. Recharge la page.' }, { status: 409 })
  prevenirApresReponse(adminSupabase, eventId, { nom: 'vote' }, user.id)
  return NextResponse.json({ ok: true, phase: 6 })
}

function refusHorsFiltre(phase: number): string {
  if (phase < PHASE_FILTRE) return 'Les scénarios n\u2019ont pas encore été validés.'
  if (phase === PHASE_FILTRE + 1) return 'Le vote est déjà ouvert.'
  return 'L\u2019événement est déjà terminé.'
}
