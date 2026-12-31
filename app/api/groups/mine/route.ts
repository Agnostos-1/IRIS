// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { NextResponse } from 'next/server'
import { autresMembres, mesGroupes } from '@/lib/groupes'

// ─── GET /api/groups/mine ──────────────────────────────────────────────────────
// Liste des groupes pour l'appli : les miens, ceux où je suis actif et ceux où
// l'on m'a invité, avec le nombre de membres actifs. Sans les adresses des
// membres. Le site utilise GET /api/groups, qui ne les envoie plus non plus.
//
// ?membres=1, pour créer un événement : ajoute les autres membres de mes
// groupes actifs (identifiant et nom) et mon identifiant.

export async function GET(req: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })

  const admin = createAdminClient()
  const groups = await mesGroupes(admin, user.id)
  if (new URL(req.url).searchParams.get('membres') !== '1') return NextResponse.json({ groups })

  try {
    const actifs = groups.filter(g => g.myStatus === 'active').map(g => g.id)
    return NextResponse.json({ groups, membres: await autresMembres(admin, actifs, user.id), moi: user.id })
  } catch (e) {
    console.error('GET /api/groups/mine — membres illisibles :', e)
    return NextResponse.json({ error: 'Impossible de charger les membres de tes groupes.' }, { status: 500 })
  }
}
