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
import { sendEventInviteEmail } from '@/lib/email/send'
import { ajouterExtraEmail, cheminInvitation } from '@/lib/invitation'

// ─── POST /api/events/[id]/invite ──────────────────────────────────────────────
// Invitation par email directement à CET événement (pas au groupe) — n'a de sens
// que si l'organisateur a activé l'invitation ouverte, auquel cas n'importe quel
// participant peut aussi inviter par ce biais. Rejoint le modèle "extra" déjà en
// place ailleurs (extra_emails) plutôt que de rattacher la personne à un groupe.

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: eventId } = await params
  const supabase      = await createClient()
  const adminSupabase = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  const refus = await refusAcces(adminSupabase, eventId, user)
  if (refus) return refus

  const { email } = await request.json()
  const clean = email?.trim().toLowerCase()
  if (!clean) return NextResponse.json({ error: 'Email requis' }, { status: 400 })

  const { data: event } = await adminSupabase
    .from('events')
    .select('created_by, open_invite, name, invite_code')
    .eq('id', eventId)
    .single()

  if (!event) return NextResponse.json({ error: 'Événement introuvable' }, { status: 404 })

  // Seul l'organisateur peut inviter si l'invitation ouverte n'est pas activée ;
  // sinon n'importe quel utilisateur authentifié consultant l'événement le peut.
  if (event.created_by !== user.id && !event.open_invite) {
    return NextResponse.json({ error: "L'invitation par email n'est pas ouverte à tous pour cet événement." }, { status: 403 })
  }

  // Ajout sans écraser une adresse ajoutée au même moment (jonction par lien).
  let ajout: 'ajoute' | 'deja'
  try {
    ajout = await ajouterExtraEmail(adminSupabase, eventId, clean)
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Invitation impossible' }, { status: 500 })
  }
  if (ajout === 'deja') {
    return NextResponse.json({ error: 'Cette personne est déjà invitée à cet événement.' }, { status: 409 })
  }

  // Indique si un compte IRIS existe déjà pour cet email, pour adapter le message
  // affiché ET le contenu de l'email envoyé.
  const { data: existing } = await adminSupabase
    .from('users')
    .select('id')
    .eq('email', clean)
    .maybeSingle()

  const { data: inviter } = await adminSupabase
    .from('users').select('display_name, email').eq('id', user.id).single()
  const inviterName = inviter?.display_name ?? inviter?.email?.split('@')[0] ?? 'Un membre IRIS'
  const joinUrl = `${(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000')}${cheminInvitation(event.invite_code)}`

  sendEventInviteEmail({
    to: clean, inviterName, eventName: event.name, joinUrl, isExistingUser: !!existing,
  }).catch(() => {})

  return NextResponse.json({ existing: !!existing })
}
