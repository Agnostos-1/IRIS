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
import { calculerFiltre, COLONNES_FILTRE } from '@/lib/iris/calcul-filtre'
import { figerFiltre, lireFinalistes, oublierFinalistes } from '@/lib/iris/vote-finalists'
import { generateEventScenarios, DBActivity, DBUser, DBAvailability, DateObj } from '@/lib/iris/scenario-engine'

// ─── GET /api/events/[id]/scenarios ──────────────────────────────────────────
// Phase 4 — affichage brut des scénarios faisables (aucun score, juste la
// composition et la timeline). Le scoring complet est fait en Phase 5 (Pareto).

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

  const { data: event } = await adminSupabase
    .from('events')
    .select('id, name, phase, proposed_dates, group_ids, budget_global, budget_overrun_pct, budget_visible, invited_member_ids, created_by, selected_date')
    .eq('id', eventId)
    .single()

  if (!event) return NextResponse.json({ error: 'Événement introuvable' }, { status: 404 })

  const { data: activities } = await adminSupabase.from('activities').select('*').eq('event_id', eventId)
  if (!activities?.length) {
    return NextResponse.json({ error: 'Aucune activité — reviens à la phase Activités.' }, { status: 400 })
  }

  const groupIds: string[] = event.group_ids ?? []
  const { data: groupMembers } = groupIds.length > 0
    ? await adminSupabase.from('group_members').select('user_id').in('group_id', groupIds)
    : { data: [] }
  const baseMemberIds = event.invited_member_ids?.length
    ? event.invited_member_ids
    : [...new Set((groupMembers ?? []).map((m: { user_id: string }) => m.user_id))]

  // Ajoute les "extras" — invités uniquement par le lien de l'événement, sans groupe —
  // qui ont soumis une disponibilité mais ne sont jamais des membres de groupe. Sans ça,
  // ils sont invisibles pour la génération de scénarios alors qu'ils ont bien répondu.
  const { data: extraAvailRows } = await adminSupabase
    .from('availabilities')
    .select('user_id')
    .eq('event_id', eventId)
    .neq('date', '1970-01-01')
  const extraIds = [...new Set((extraAvailRows ?? []).map(r => r.user_id))].filter(uid => !baseMemberIds.includes(uid))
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

  const avails = (availabilities ?? []).filter(a => a.date !== '1970-01-01') as DBAvailability[]

  // Adresse de départ alternative pour CET événement, si renseignée — remplace celle
  // du profil pour le calcul de distance, sans jamais modifier le profil permanent.
  const startOverrideByUser = new Map<string, { lat: number; lng: number }>()
  for (const row of (availabilities ?? [])) {
    if (row.start_lat != null && row.start_lng != null) {
      startOverrideByUser.set(row.user_id, { lat: row.start_lat, lng: row.start_lng })
    }
  }
  const users = (profiles ?? []).map(p => {
    const override = startOverrideByUser.get(p.id)
    return override ? { ...p, home_lat: override.lat, home_lng: override.lng } : p
  }) as DBUser[]

  const selectedDate = event.selected_date as DateObj | null
  const rawDates: DateObj[] = selectedDate
    ? [selectedDate]
    : Array.isArray(event.proposed_dates)
      ? event.proposed_dates.map((d: string | DateObj) => typeof d === 'string' ? { date: d } : d)
      : []

  const { scenarios, eliminatedActivities } = generateEventScenarios({
    rawDates,
    activities:   activities as DBActivity[],
    users,
    avails,
    budgetGlobal: event.budget_global,
  })

  // Plafond de l'organisateur, dépassement compris. Le dépassement est signalé
  // scénario par scénario : envoyer le plafond lui-même révélerait un montant
  // que l'organisateur a pu masquer.
  const plafond = event.budget_global != null
    ? event.budget_global * (1 + (event.budget_overrun_pct ?? 0))
    : null
  const budgetMontre = event.budget_visible !== false || event.created_by === user.id

  // Réponse allégée — aucune donnée personnelle d'autrui (pas de préférences, pas de scores)
  const publicScenarios = scenarios.map(s => ({
    id:               s.id,
    date:             s.date,
    dayLabel:         s.dayLabel,
    activityIds:      s.activityIds,
    activityNames:    s.activities.map(a => a.name),
    activities:       s.activities,
    timeline:         s.timeline,
    windowStart:      s.windowStart,
    windowEnd:        s.windowEnd,
    totalCost:        s.totalCost,
    totalTimeMinutes: s.totalTimeMinutes,
    totalWaitMinutes: s.totalWaitMinutes,
    participantCount: s.activeUsers.length,
    exceedsBudget:    plafond != null && s.totalCost * s.activeUsers.length > plafond,
  }))

  return NextResponse.json({
    event:                { id: event.id, name: event.name, phase: event.phase, created_by: event.created_by },
    scenarios:            publicScenarios,
    eliminatedActivities: [...new Map(eliminatedActivities.map(e => [e.id + e.date, e])).values()],
    participantCount:     (profiles ?? []).length,
    activityCount:        activities.length,
    currentUserId:        user.id,
    organizerBudget: event.budget_global != null ? {
      amount:     budgetMontre ? event.budget_global : null,
      overrunPct: budgetMontre ? (event.budget_overrun_pct ?? 0) : null,
      limit:      budgetMontre ? plafond : null,
      visible:    event.budget_visible !== false,
    } : null,
  })
}

// ─── PATCH /api/events/[id]/scenarios ────────────────────────────────────────
// Organisateur : clôture phase 4 → phase 5, ou retour phase 3 (activités)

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

  const { data: event } = await adminSupabase.from('events').select(`${COLONNES_FILTRE}, created_by, phase`).eq('id', eventId).single()
  if (!event)                       return NextResponse.json({ error: 'Introuvable' },  { status: 404 })
  if (event.created_by !== user.id) return NextResponse.json({ error: 'Non autorisé' }, { status: 403 })

  // Chaque transition n'est permise que depuis certaines phases, et la mise à
  // jour en dépend dans la même requête : une page restée ouverte ne peut plus
  // ramener en arrière un événement en vote ou terminé.
  if (body.action === 'close_phase4') {
    if (event.phase !== PHASE_SCENARIOS) {
      return NextResponse.json({ error: refusValidation(event.phase) }, { status: 409 })
    }
    // La liste est arrêtée : le filtre est calculé maintenant et figé, avant
    // que quiconque voie un score. Plus rien ne le recalcule ensuite.
    let calcul
    try {
      calcul = await calculerFiltre(adminSupabase, event)
    } catch (e) {
      return NextResponse.json({ error: e instanceof Error ? e.message : 'Impossible de calculer le filtre.' }, { status: 500 })
    }
    const { data: modifie, error } = await adminSupabase.from('events')
      .update({ phase: 5, updated_at: new Date().toISOString() })
      .eq('id', eventId).eq('phase', PHASE_SCENARIOS)
      .select('id')
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    if (!modifie?.length) return NextResponse.json({ error: AVANCE_ENTRE_TEMPS }, { status: 409 })
    // Écrit seulement par la requête qui a fait passer l'événement en phase 5 :
    // une validation concurrente perdue ne touche à rien (elle aurait sinon pu
    // écraser une version déjà affichée, voire déjà soumise au vote). Entre la
    // phase et l'écriture, un seul aller-retour : tout calcul paresseux lancé
    // entre-temps arrive après, et n'écrase pas.
    try {
      await figerFiltre(adminSupabase, eventId, calcul.result, calcul.totalScenarios)
    } catch (e) {
      // L'événement est en phase 5 sans version figée à jour : on efface toute
      // version d'un tour précédent, pour que le premier affichage la calcule.
      console.error('[scenarios] filtre non figé à la validation', e)
      await oublierFinalistes(adminSupabase, eventId).catch(console.error)
    }
    // Sans finaliste, l'organisateur ne peut que rouvrir les activités : c'est
    // cette étape-là que les participants apprendront.
    if (calcul.result.finalists.length > 0) {
      prevenirApresReponse(adminSupabase, eventId, { nom: 'finalistes' }, user.id)
    }
    return NextResponse.json({ ok: true, phase: 5 })
  }

  if (body.action === 'revert_to_activities') {
    // Depuis le filtre, seulement s'il ne reste aucun finaliste : une fois les
    // scores visibles, on ne revient plus en arrière parce qu'ils déplaisent.
    // Plus du tout après : le vote a commencé.
    if (!PHASES_RETOUR_POSSIBLE.includes(event.phase)) {
      return NextResponse.json({ error: refusRetour(event.phase) }, { status: 409 })
    }
    if (event.phase === PHASE_FILTRE) {
      let finalistes: number
      try {
        const fige = await lireFinalistes(adminSupabase, eventId)
        // Validé avant cette règle : pas de version figée, on recalcule.
        finalistes = fige ? fige.finalists.length : (await calculerFiltre(adminSupabase, event)).result.finalists.length
      } catch (e) {
        return NextResponse.json({ error: e instanceof Error ? e.message : 'Filtre introuvable.' }, { status: 500 })
      }
      if (finalistes > 0) {
        return NextResponse.json({
          error: 'Des finalistes ont été retenus : on ne revient plus aux activités. Le vote peut s’ouvrir, ou le scénario être retenu.',
        }, { status: 409 })
      }
    }
    const { data: modifie, error } = await adminSupabase.from('events')
      .update({ phase: 3, updated_at: new Date().toISOString() })
      .eq('id', eventId).eq('phase', event.phase)
      .select('id')
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    if (!modifie?.length) return NextResponse.json({ error: AVANCE_ENTRE_TEMPS }, { status: 409 })
    // Le prochain tour figera son propre filtre. Une version restée en place
    // serait sans effet (remplacée à la prochaine validation, jamais servie
    // avant la phase 5) : un échec ici n'empêche pas le retour.
    await oublierFinalistes(adminSupabase, eventId).catch(e => console.error('Filtre figé non effacé :', e))
    prevenirApresReponse(adminSupabase, eventId, { nom: 'reouverture' }, user.id)
    return NextResponse.json({ ok: true, phase: 3 })
  }

  return NextResponse.json({ error: 'Action non reconnue' }, { status: 400 })
}

const PHASE_SCENARIOS = 4
const PHASE_FILTRE = 5
const PHASES_RETOUR_POSSIBLE = [4, 5]
const AVANCE_ENTRE_TEMPS = 'L\u2019événement a avancé entre-temps. Recharge la page.'

function refusValidation(phase: number): string {
  if (phase < PHASE_SCENARIOS) return 'Les activités ne sont pas encore clôturées : il n\u2019y a pas de scénarios à valider.'
  if (phase === 5) return 'Les scénarios ont déjà été validés.'
  if (phase === 6) return 'Le vote est déjà ouvert.'
  return 'L\u2019événement est déjà terminé.'
}

function refusRetour(phase: number): string {
  if (phase === 3) return 'L\u2019événement est déjà en phase Activités.'
  if (phase < 3) return 'Les activités ne sont pas encore ouvertes.'
  if (phase === 6) return 'Le vote est ouvert : les activités ne peuvent plus être rouvertes.'
  return 'L\u2019événement est terminé : les activités ne peuvent plus être rouvertes.'
}
