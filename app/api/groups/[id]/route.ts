// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { NextResponse } from 'next/server'
import { accepterInvitationGroupe, detailGroupe } from '@/lib/groupes'

// ─── GET /api/groups/[id] ──────────────────────────────────────────────────────
// Détail d'un groupe pour l'appli (lib/groupes.ts). 404 pour qui n'en est ni
// propriétaire, ni membre actif ou invité : comme pour les événements, on ne
// confirme pas l'existence d'un groupe à un extérieur.

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })

  const detail = await detailGroupe(createAdminClient(), id, user)
  if (!detail) return NextResponse.json({ error: 'Groupe introuvable' }, { status: 404 })
  return NextResponse.json(detail)
}

// ─── POST /api/groups/[id] ─────────────────────────────────────────────────────
// { action: 'accepter' } : accepter l'invitation à ce groupe. Le site passe
// par le lien du groupe ; l'appli le permet depuis la page du groupe, sans
// avoir à retrouver l'email d'invitation.

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })

  const { action } = await request.json().catch(() => ({}))
  if (action !== 'accepter') return NextResponse.json({ error: 'Action inconnue' }, { status: 400 })

  const admin = createAdminClient()
  const detail = await detailGroupe(admin, id, user)
  if (!detail) return NextResponse.json({ error: 'Groupe introuvable' }, { status: 404 })
  if (detail.group.myStatus !== 'invited') return NextResponse.json({ ok: true, dejaMembre: true })

  await accepterInvitationGroupe(admin, id, user.id)
  return NextResponse.json({ ok: true })
}
