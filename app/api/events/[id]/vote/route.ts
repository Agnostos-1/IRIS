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
import type { DateObj } from '@/lib/iris/scenario-engine'
import { persistWinningScenario, FinalisteFige, TransitionDejaFaite } from '@/lib/iris/pareto-engine'
import { calculerFiltre, COLONNES_FILTRE } from '@/lib/iris/calcul-filtre'
import { figerFiltre, lireFinalistes, oublierFinalistes, FinalistesFiges } from '@/lib/iris/vote-finalists'
import { computeCondorcetWinner } from '@/lib/iris/condorcet'

const NONE_OPTION = 'NONE'

function timeToMinutesLocal(t: string): number {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + (m ?? 0)
}

const FALLBACK_VOTE_WINDOW_MS = 48 * 60 * 60 * 1000 // 48h — utilisé si la date de l'événement est déjà passée ou trop proche

// Le vote doit se clôturer avant l'événement, mais pas pile à son horaire — il faut
// laisser une marge pour que chacun prenne connaissance du résultat et s'organise.
// On retient 85% du temps disponible entre l'ouverture du vote et le début de
// l'événement ; les 15% restants sont une marge de sécurité logistique.
const DEADLINE_BUFFER_FRACTION = 0.85
// Marge minimale absolue avant l'événement — même si 85% du temps restant tombe plus
// tard, le vote ne doit jamais se clôturer à moins de 48h de l'événement lui-même,
// pour laisser le temps à chacun de prendre connaissance du résultat et de s'organiser.
const MIN_MARGIN_BEFORE_EVENT_MS = 48 * 60 * 60 * 1000

function computeDeadlineProgress(voteStartedAt: string | null, eventDate: string | undefined, eventStartTime: string | undefined) {
  if (!voteStartedAt) return { progressPct: 0, isExpired: false, deadlineISO: null as string | null }
  const start = new Date(voteStartedAt).getTime()
  const now   = Date.now()

  const eventMoment = eventDate ? new Date(`${eventDate}T${eventStartTime ?? '09:00'}:00`).getTime() : NaN
  let deadline = !isNaN(eventMoment) ? start + (eventMoment - start) * DEADLINE_BUFFER_FRACTION : NaN

  // Applique la marge minimale de 48h avant l'événement, même si le calcul proportionnel
  // (85%) donnerait un résultat plus tardif.
  if (!isNaN(eventMoment)) {
    deadline = Math.min(deadline, eventMoment - MIN_MARGIN_BEFORE_EVENT_MS)
  }

  // Si la date de l'événement est déjà passée (ou trop proche pour laisser une marge
  // exploitable), ce n'est pas un délai réaliste — on retombe sur une fenêtre par défaut de 48h.
  if (!eventDate || isNaN(deadline) || deadline <= start + 60 * 60 * 1000) {
    deadline = start + FALLBACK_VOTE_WINDOW_MS
  }

  const pct = Math.min(100, Math.max(0, ((now - start) / (deadline - start)) * 100))
  return { progressPct: pct, isExpired: pct >= 100, deadlineISO: new Date(deadline).toISOString() }
}

const PHASE_VOTE = 6

async function chargerEvenement(adminSupabase: ReturnType<typeof createAdminClient>, eventId: string) {
  const { data: event } = await adminSupabase
    .from('events')
    .select('id, name, phase, group_id, group_ids, created_by, selected_date, vote_started_at')
    .eq('id', eventId)
    .single()
  return event
}

// Les finalistes du vote en cours : ceux figés à la validation des scénarios.
// Un vote ouvert avant cette règle peut ne pas en avoir : ils le sont au
// premier passage, d'après le calcul du moment — et ne bougent plus ensuite.
async function finalistesDuVote(adminSupabase: ReturnType<typeof createAdminClient>, eventId: string): Promise<FinalistesFiges> {
  const vide: FinalistesFiges = { voterIds: [], finalists: [], frozenAt: '', evaluation: null }
  const figes = await lireFinalistes(adminSupabase, eventId)
  if (figes) return figes
  const { data: event } = await adminSupabase.from('events').select(COLONNES_FILTRE).eq('id', eventId).single()
  if (!event) return vide
  const { result, totalScenarios } = await calculerFiltre(adminSupabase, event)
  if (result.finalists.length === 0) return vide
  await figerFiltre(adminSupabase, eventId, result, totalScenarios, { seulementSiAbsent: true })
  // Relu : si deux passages simultanés ont figé, c'est la version stockée qui fait foi.
  return (await lireFinalistes(adminSupabase, eventId)) ?? vide
}

// ─── Tally : calcule le vainqueur et persiste le résultat ─────────────────────

async function tally(
  adminSupabase: ReturnType<typeof createAdminClient>,
  eventId: string,
  groupIds: string[],
  finalists: FinalisteFige[],
  activeUserIds: string[],
  /** Personne dont la requête conclut le vote : elle voit le résultat à l'écran. */
  auteurId: string,
) {
  const candidates = [...finalists.map(f => f.scenario.id), NONE_OPTION]
  const candidateLabels: Record<string, string> = Object.fromEntries(
    finalists.map(f => [f.scenario.id, f.scenario.activities.map(a => a.name).join(' + ')])
  )
  candidateLabels[NONE_OPTION] = 'Aucun de ces scénarios'

  const { data: tousLesVotes } = await adminSupabase
    .from('votes')
    .select('user_id, ranking')
    .eq('event_id', eventId)
  // Seuls les votants figés comptent : un bulletin d'une autre personne (déposé
  // avant que le vote ne le refuse) ne pèse pas sur le résultat.
  const existingVotes = (tousLesVotes ?? []).filter(v => activeUserIds.includes(v.user_id))

  const votedIds = new Set(existingVotes.map(v => v.user_id))
  const rankings: string[][] = existingVotes.map(v => v.ranking as string[])

  // Complète avec un classement par défaut pour les non-votants (leur propre utilité, NONE en dernier)
  const defaultRows: { event_id: string; user_id: string; ranking: string[]; is_default: boolean }[] = []
  for (const uid of activeUserIds) {
    if (votedIds.has(uid)) continue
    const sorted = [...finalists].sort((a, b) => {
      const ua = a.perUser.find(u => u.userId === uid)?.uPrime ?? 0
      const ub = b.perUser.find(u => u.userId === uid)?.uPrime ?? 0
      return ub - ua
    })
    const ranking = [...sorted.map(f => f.scenario.id), NONE_OPTION]
    rankings.push(ranking)
    defaultRows.push({ event_id: eventId, user_id: uid, ranking, is_default: true })
  }
  if (defaultRows.length > 0) {
    await adminSupabase.from('votes').upsert(defaultRows, { onConflict: 'event_id,user_id' })
  }

  const condorcet = computeCondorcetWinner(rankings, candidates)

  if (condorcet.winner === NONE_OPTION) {
    // Nettoie les votes de ce cycle — s'ils restaient en base, un futur second cycle de
    // vote sur ce même événement pourrait les compter à tort (ID de scénarios obsolètes,
    // compteur de votants déjà "complet" avant même que quiconque ait revoté).
    await adminSupabase.from('votes').delete().eq('event_id', eventId)
    // Idem pour les préférences en attente de synchro — sinon un participant qui n'a
    // jamais vu la pop-up du 1er tour pourrait se voir reproposer une synchro obsolète
    // si une activité du même type revient dans ce nouveau tour d'Activités.
    await adminSupabase.from('availabilities').update({ pref_overrides: {} }).eq('event_id', eventId)
    // Et les finalistes figés : le prochain tour de vote figera les siens.
    await oublierFinalistes(adminSupabase, eventId)

    // Conditionné à la phase : deux conclusions simultanées ne préviennent qu'une fois.
    const { data: conclu } = await adminSupabase
      .from('events')
      .update({
        phase: 3,
        vote_started_at: null,
        vote_result: { ...condorcet, candidates, candidateLabels, concludedAt: new Date().toISOString(), outcome: 'none' },
        updated_at: new Date().toISOString(),
      })
      .eq('id', eventId)
      .eq('phase', PHASE_VOTE)
      .select('id')
    if (conclu?.length) prevenirApresReponse(adminSupabase, eventId, { nom: 'aucunVainqueur' }, auteurId)
    // On mène vers la page Résultats (qui explique la décision et le pourquoi),
    // pas directement vers Activités — personne ne doit atterrir là sans comprendre
    // que c'est le groupe qui a collectivement choisi de repartir de zéro.
    return { phase: 3, redirectTo: 'results' as const }
  }

  const winning = finalists.find(f => f.scenario.id === condorcet.winner)!

  try {
    // Conditionné à la phase du vote : deux derniers votes simultanés (ou un vote
    // et l'échéance) ne concluent qu'une fois, historique d'équité compris.
    await persistWinningScenario(adminSupabase, eventId, groupIds, winning, {
      method: condorcet.method, pairwise: condorcet.pairwise, bordaScores: condorcet.bordaScores, candidates, candidateLabels,
    }, { expectedPhase: PHASE_VOTE })
    prevenirApresReponse(adminSupabase, eventId, {
      nom: 'resultat', activites: winning.scenario.activities.map(a => a.name),
    }, auteurId)
  } catch (e) {
    // Déjà conclu par l'autre requête : même issue pour celle-ci.
    if (!(e instanceof TransitionDejaFaite)) throw e
  }

  return { phase: 7, redirectTo: 'results' as const }
}

// ─── GET /api/events/[id]/vote ─────────────────────────────────────────────────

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
  const selectedDate = event.selected_date as DateObj | null

  if (event.phase >= 7) {
    return NextResponse.json({ concluded: true, redirectTo: 'results', currentUserId: user.id })
  }
  if (event.phase === 3) {
    return NextResponse.json({ concluded: true, redirectTo: 'activities', currentUserId: user.id })
  }
  if (event.phase !== PHASE_VOTE) {
    return NextResponse.json({ error: 'Le vote n\'est pas encore ouvert pour cet événement.' }, { status: 400 })
  }

  let figes: FinalistesFiges
  try {
    figes = await finalistesDuVote(adminSupabase, eventId)
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Finalistes introuvables.' }, { status: 500 })
  }
  const finalists = figes.finalists
  const activeUserIds = figes.voterIds
  const effectiveGroupIds = event.group_ids?.length ? event.group_ids : (event.group_id ? [event.group_id] : [])

  const { data: tousLesVotes } = await adminSupabase.from('votes').select('user_id, ranking, is_default').eq('event_id', eventId)
  // Seuls les votants figés comptent, sinon un bulletin extérieur pouvait
  // clore le vote avant que tous les participants aient voté.
  const existingVotes = (tousLesVotes ?? []).filter(v => activeUserIds.includes(v.user_id))
  const votedCount = new Set(existingVotes.map(v => v.user_id)).size
  const totalParticipants = activeUserIds.length

  const { progressPct, isExpired, deadlineISO } = computeDeadlineProgress(
    event.vote_started_at, selectedDate?.date, selectedDate?.startTime
  )

  const shouldConclude = totalParticipants > 0 && (votedCount >= totalParticipants || isExpired)

  if (shouldConclude) {
    try {
      const outcome = await tally(adminSupabase, eventId, effectiveGroupIds, finalists, activeUserIds, user.id)
      return NextResponse.json({ concluded: true, redirectTo: outcome.redirectTo, currentUserId: user.id })
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Erreur lors de la clôture du vote.'
      return NextResponse.json({ error: message }, { status: 500 })
    }
  }

  const myVote = existingVotes.find(v => v.user_id === user.id)

  const candidatesForClient = finalists.map(f => {
    const mine = f.perUser.find(u => u.userId === user.id)
    return {
      id:               f.scenario.id,
      date:             f.scenario.date,
      dayLabel:         f.scenario.dayLabel,
      participantCount: f.perUser.length,
      activities:       f.scenario.activities,
      timeline:         f.scenario.timeline,
      windowStart:      f.scenario.windowStart,
      windowEnd:        f.scenario.windowEnd,
      totalCost:        f.scenario.totalCost,
      totalTimeMinutes: f.scenario.totalTimeMinutes,
      totalWaitMinutes: f.scenario.totalWaitMinutes,
      groupScore:       f.groupScore,
      myScore:          mine ? mine.uPrime : null,
    }
  })

  return NextResponse.json({
    concluded: false,
    event: { id: event.id, name: event.name, phase: event.phase, created_by: event.created_by },
    candidates: candidatesForClient,
    myRanking: myVote ? myVote.ranking : null,
    canVote: activeUserIds.includes(user.id),
    progress: { votedCount, totalParticipants, progressPct, isExpired, deadlineISO },
    currentUserId: user.id,
  })
}

// ─── POST /api/events/[id]/vote ────────────────────────────────────────────────

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: eventId } = await params
  const supabase        = await createClient()
  const adminSupabase   = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })

  const body = await req.json()
  const ranking: string[] = body.ranking

  if (!Array.isArray(ranking) || !ranking.includes(NONE_OPTION)) {
    return NextResponse.json({ error: 'Classement invalide.' }, { status: 400 })
  }

  const event = await chargerEvenement(adminSupabase, eventId)
  if (!event) return NextResponse.json({ error: 'Événement introuvable' }, { status: 404 })

  if (event.phase !== PHASE_VOTE) return NextResponse.json({ error: 'Le vote n\'est plus ouvert.' }, { status: 400 })

  let figes: FinalistesFiges
  try {
    figes = await finalistesDuVote(adminSupabase, eventId)
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Finalistes introuvables.' }, { status: 500 })
  }
  const finalists = figes.finalists

  if (!figes.voterIds.includes(user.id)) {
    return NextResponse.json({ error: 'Tu ne fais pas partie des participants de ce vote.' }, { status: 403 })
  }

  const validIds = new Set([...finalists.map(f => f.scenario.id), NONE_OPTION])
  if (ranking.length !== validIds.size || !ranking.every(id => validIds.has(id))) {
    return NextResponse.json({ error: 'Le classement ne correspond pas aux scénarios proposés.' }, { status: 400 })
  }

  const { error } = await adminSupabase
    .from('votes')
    .upsert({ event_id: eventId, user_id: user.id, ranking, is_default: false, submitted_at: new Date().toISOString() }, { onConflict: 'event_id,user_id' })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Vérifie si c'était le dernier vote nécessaire
  const activeUserIds = figes.voterIds
  const effectiveGroupIds = event.group_ids?.length ? event.group_ids : (event.group_id ? [event.group_id] : [])

  const { data: existingVotes } = await adminSupabase.from('votes').select('user_id').eq('event_id', eventId)
  const votedCount = new Set((existingVotes ?? []).map(v => v.user_id).filter(uid => activeUserIds.includes(uid))).size

  if (activeUserIds.length > 0 && votedCount >= activeUserIds.length) {
    try {
      const outcome = await tally(adminSupabase, eventId, effectiveGroupIds, finalists, activeUserIds, user.id)
      return NextResponse.json({ ok: true, concluded: true, redirectTo: outcome.redirectTo })
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Erreur lors de la clôture du vote.'
      return NextResponse.json({ error: message }, { status: 500 })
    }
  }

  return NextResponse.json({ ok: true, concluded: false })
}
