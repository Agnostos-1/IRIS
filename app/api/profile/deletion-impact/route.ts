// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { NextResponse } from 'next/server'
import { impactEffacement } from '@/lib/effacement-profil'

// ─── GET /api/profile/deletion-impact ──────────────────────────────────────────
// Liste ce qui peut être transmis avant l'effacement du profil : groupes dont
// je suis propriétaire, et événements que j'organise et qui ne sont ni conclus
// (phase 7) ni annulés, avec pour chacun les repreneurs possibles. Une liste de
// repreneurs vide veut dire que je reste responsable (voir lib/effacement-profil).

export async function GET() {
  const supabase      = await createClient()
  const adminSupabase = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })

  return NextResponse.json(await impactEffacement(adminSupabase, user.id))
}
