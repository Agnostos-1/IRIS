// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { NextResponse } from 'next/server'
import { mesGroupes } from '@/lib/groupes'

// ─── GET /api/groups/mine ──────────────────────────────────────────────────────
// Liste des groupes pour l'appli : les miens, ceux où je suis actif et ceux où
// l'on m'a invité, avec le nombre de membres actifs. Sans les adresses des
// membres. Le site utilise GET /api/groups, qui ne les envoie plus non plus.

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })

  return NextResponse.json({ groups: await mesGroupes(createAdminClient(), user.id) })
}
