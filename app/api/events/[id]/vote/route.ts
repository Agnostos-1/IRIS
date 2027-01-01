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
import type { DateObj } from '@/lib/iris/scenario-engine'
import type { FinalistesFiges } from '@/lib/iris/vote-finalists'
import { NONE_OPTION, PHASE_VOTE, chargerEvenement, computeDeadlineProgress, finalistesDuVote, tally } from '@/lib/iris/conclusion-vote'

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
