// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { NextResponse } from 'next/server'
import { quitterGroupe, repreneursPourProprietaire, supprimerGroupe } from '@/lib/groupes-sortie'

// ─── GET /api/groups/[id]/sortie ───────────────────────────────────────────────
// Pour le propriétaire : les membres actifs à qui il peut confier le groupe
// avant de le quitter. 404 pour les autres.

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })

  try {
    const repreneurs = await repreneursPourProprietaire(createAdminClient(), id, user.id)
    if (!repreneurs) return NextResponse.json({ error: 'Groupe introuvable' }, { status: 404 })
    return NextResponse.json({ repreneurs })
  } catch (e) {
    console.error('GET /api/groups/[id]/sortie — échec:', e)
    return NextResponse.json({ error: 'Lecture impossible pour l\u2019instant.' }, { status: 500 })
  }
}

// ─── POST /api/groups/[id]/sortie ──────────────────────────────────────────────
// { action: 'quitter', repreneur?: userId } : quitter le groupe (le
// propriétaire nomme un repreneur). { action: 'supprimer' } : archiver le
// groupe, propriétaire seulement (lib/groupes-sortie.ts).

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })

  const corps = await request.json().catch(() => ({}))
  const admin = createAdminClient()
  try {
    const resultat =
      corps.action === 'quitter' ? await quitterGroupe(admin, id, user.id, typeof corps.repreneur === 'string' ? corps.repreneur : null)
      : corps.action === 'supprimer' ? await supprimerGroupe(admin, id, user.id)
      : null
    if (!resultat) return NextResponse.json({ error: 'Action inconnue' }, { status: 400 })
    if (!resultat.ok) return NextResponse.json({ error: resultat.erreur }, { status: resultat.statut })
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('POST /api/groups/[id]/sortie — échec:', e)
    return NextResponse.json({ error: 'Opération impossible pour l\u2019instant.' }, { status: 500 })
  }
}
