// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { demarrer, lireEtat, ORIGINES, profilIncomplet, versHttp, type Origine } from '@/lib/question-engine/stockage'

// ─── GET /api/question-engine ────────────────────────────────────────────────
// Parcours en cours de la personne connectée : { etat } (null s'il n'y en a pas),
// et profilIncomplet : vrai tant qu'aucun profil n'a été validé (premier lancement à proposer).

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })

  const admin = createAdminClient()
  const [etat, incomplet] = await Promise.all([lireEtat(admin, user.id), profilIncomplet(admin, user.id)])
  return NextResponse.json({ etat, profilIncomplet: incomplet })
}

// ─── POST /api/question-engine ───────────────────────────────────────────────
// Démarre un parcours, ou reprend celui en cours.
// body : { origine: 'premier_lancement' | 'affiner' } → { etat, repris }

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })

  const corps = await request.json().catch(() => null)
  const origine = corps?.origine
  if (!ORIGINES.includes(origine)) {
    return NextResponse.json({ error: 'Origine invalide', code: 'origine' }, { status: 400 })
  }
  return versHttp(await demarrer(createAdminClient(), user.id, origine as Origine))
}
