// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { NextResponse } from 'next/server'
import { sendEventInviteEmail } from '@/lib/email/send'
import { cheminInvitation } from '@/lib/invitation'
import { groupesDe, refusAcces } from '@/lib/iris/acces-evenement'
import { groupesOuJOrganise, sansGroupesArchives } from '@/lib/groupes'
import { QUORUM_MAX, QUORUM_MIN, echeanceValide, quorumValide } from '@/lib/iris/quorum'

export async function POST(request: Request) {
  const supabase      = await createClient()
  const adminSupabase = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })

  const {
    name, description, groupIds, location, locationMode,
    extraEmails, openInvite, proposedDates, quorum, budgetGlobal, budgetOverrunPct, budgetVisible,
    invitedMemberIds: conviesDemandes, sourceEventId, deadline, origine,
  } = await request.json()

  if (!name?.trim())       return NextResponse.json({ error: 'Nom requis' }, { status: 400 })
  if (!Array.isArray(groupIds) || !groupIds.length)   return NextResponse.json({ error: 'Au moins un groupe requis' }, { status: 400 })
  if (!proposedDates?.length) return NextResponse.json({ error: 'Au moins une date requise' }, { status: 400 })

  if (deadline && !echeanceValide(deadline)) return NextResponse.json({ error: 'Date limite de réponse invalide.' }, { status: 400 })
  if (quorum != null) {
    if (!quorumValide(quorum)) return NextResponse.json({ error: `Le quorum doit être compris entre ${QUORUM_MIN} et ${QUORUM_MAX} personnes.` }, { status: 400 })
    if (!deadline) return NextResponse.json({ error: 'Le quorum demande une date limite de réponse.' }, { status: 400 })
  }

  // Dupliquer copie les activités de la source : il faut pouvoir la lire.
  let groupesSource: string[] = []
  if (sourceEventId) {
    const refus = await refusAcces(adminSupabase, sourceEventId, user)
    if (refus) return refus
    const { data: source } = await adminSupabase
      .from('events').select('group_id, group_ids').eq('id', sourceEventId).single()
    if (source) groupesSource = groupesDe(source)
  }

  // Créer un événement convie les membres des groupes et leur écrit : seulement
  // les groupes où j'organise, ou ceux de l'événement que je duplique (le site
  // les reprend tous, même ceux dont je ne fais pas partie).
  let miens: Set<string>
  try {
    miens = await groupesOuJOrganise(adminSupabase, groupIds, user.id)
    // Un groupe supprimé depuis ne revient pas par la duplication.
    groupesSource = await sansGroupesArchives(adminSupabase, groupesSource)
  } catch (e) {
    console.error('POST /api/events — groupes illisibles :', e)
    return NextResponse.json({ error: 'Vérification des groupes impossible. Réessaie.' }, { status: 500 })
  }
  if (groupIds.some((g: unknown) => typeof g !== 'string' || !(miens.has(g) || groupesSource.includes(g)))) {
    return NextResponse.json({ error: 'Un des groupes choisis est introuvable.' }, { status: 404 })
  }

  // Même chose pour la liste des conviés : des membres de ces groupes, et moi.
  let invitedMemberIds: string[] | null = null
  if (Array.isArray(conviesDemandes)) {
    const { data: membres, error: erreurMembres } = await adminSupabase
      .from('group_members').select('user_id').in('group_id', groupIds)
    if (erreurMembres) return NextResponse.json({ error: erreurMembres.message }, { status: 500 })
    const possibles = new Set((membres ?? []).map((m: { user_id: string }) => m.user_id))
    invitedMemberIds = [...new Set([user.id, ...conviesDemandes.filter((id: string) => possibles.has(id))])]
  }

  const primaryGroupId = groupIds[0]

  const { data: event, error } = await adminSupabase
    .from('events')
    .insert({
      group_id:       primaryGroupId,
      group_ids:      groupIds,
      name:           name.trim(),
      description:    description || null,
      location:       location || null,
      location_mode:  locationMode || 'zone',
      extra_emails:   extraEmails || [],
      open_invite:    openInvite || false,
      phase:          2,
      proposed_dates: proposedDates,
      quorum:         quorum ?? null,
      deadline:       deadline || null,
      // Rappel à J-2, actif par défaut comme l'annoncent les réglages.
      ...(deadline ? { auto_reminder: true } : {}),
      budget_global:      typeof budgetGlobal === 'number' && Number.isFinite(budgetGlobal) && budgetGlobal > 0 ? budgetGlobal : null,
      budget_overrun_pct: typeof budgetOverrunPct === 'number' ? Math.min(1, Math.max(0, budgetOverrunPct)) : 0,
      budget_visible:     budgetVisible !== false,
      invited_member_ids: invitedMemberIds,
      created_by:     user.id,
      // Décide de l'email de bilan du quorum (lib/email/bilan-quorum.ts).
      origine:        origine === 'site' || origine === 'appli' ? origine : null,
    })
    .select('id, invite_code')
    .single()

  if (error || !event) {
    return NextResponse.json({ error: error?.message ?? 'Erreur création' }, { status: 500 })
  }

  // Duplication d'un événement existant — copie ses activités dans le nouvel
  // événement, en attribuant TOUTES à l'organisateur actuel (peu importe qui les
  // avait proposées à l'origine), pour qu'il puisse librement les éditer/supprimer.
  if (sourceEventId) {
    const { data: sourceActivities } = await adminSupabase
      .from('activities')
      .select('name, type, type_parent, address, address_lat, address_lng, duration_minutes, cost_per_person, opening_hours, social_level, no_stairs, pets_allowed, is_intense, is_high_altitude, is_aquatic, is_loud, has_strobe, smoke_free, has_pets, gluten_ok, seafood_ok, halal_ok, alcohol_free, pregnancy_ok, kid_ok, vegan_ok, nut_ok, diab_ok')
      .eq('event_id', sourceEventId)

    if (sourceActivities?.length) {
      const copies = sourceActivities.map(a => ({ ...a, event_id: event.id, suggested_by: user.id }))
      const { error: copyError } = await adminSupabase.from('activities').insert(copies)
      if (copyError) {
        console.error('Duplication événement — échec de la copie des activités:', copyError)
      }
    }
  }

  // Notifie les participants qui n'auraient autrement aucun moyen de découvrir
  // l'événement avant leur prochaine connexion : membres réellement invités des
  // groupes concernés, et participants "extra" ajoutés directement par email.
  const { data: inviter } = await adminSupabase
    .from('users').select('display_name, email').eq('id', user.id).single()
  const inviterName = inviter?.display_name ?? inviter?.email?.split('@')[0] ?? 'Un membre IRIS'
  const joinUrl = `${(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000')}${cheminInvitation(event.invite_code)}`

  let memberIds: string[] = invitedMemberIds ?? []
  if (!invitedMemberIds) {
    const { data: groupMembers } = await adminSupabase
      .from('group_members').select('user_id').in('group_id', groupIds)
    memberIds = [...new Set((groupMembers ?? []).map((m: { user_id: string }) => m.user_id))]
  }
  memberIds = memberIds.filter(id => id !== user.id)

  if (memberIds.length > 0) {
    const { data: members } = await adminSupabase
      .from('users').select('email').in('id', memberIds)
    for (const m of (members ?? [])) {
      sendEventInviteEmail({
        to: m.email, inviterName, eventName: name.trim(), joinUrl, isExistingUser: true,
      }).catch(() => {})
    }
  }
  if (extraEmails?.length > 0) {
    const { data: extraExisting } = await adminSupabase
      .from('users').select('email').in('email', extraEmails)
    const existingEmails = new Set((extraExisting ?? []).map(u => u.email))
    for (const email of extraEmails) {
      sendEventInviteEmail({
        to: email, inviterName, eventName: name.trim(), joinUrl, isExistingUser: existingEmails.has(email),
      }).catch(() => {})
    }
  }

  return NextResponse.json({ id: event.id, invite_code: event.invite_code })
}