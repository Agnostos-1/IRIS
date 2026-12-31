// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { NextResponse } from 'next/server'
import { refusAcces } from '@/lib/iris/acces-evenement'

// ─── POST /api/events/[id]/masquer ─────────────────────────────────────────────
// { masque: true } range l'événement dans la section « Masqués » de ma liste ;
// { masque: false } l'en sort. Privé : l'événement n'est pas modifié, et
// personne d'autre ne le sait (table evenements_masques, SQL du 31/12/2026).

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })

  const admin = createAdminClient()
  const refus = await refusAcces(admin, id, user)
  if (refus) return refus

  const { masque } = await request.json().catch(() => ({}))
  if (typeof masque !== 'boolean') {
    return NextResponse.json({ error: 'Indique masque: true ou false.' }, { status: 400 })
  }

  const { error } = masque
    ? await admin.from('evenements_masques')
        .upsert({ user_id: user.id, event_id: id }, { onConflict: 'user_id,event_id', ignoreDuplicates: true })
    : await admin.from('evenements_masques').delete().eq('user_id', user.id).eq('event_id', id)

  if (error) {
    console.error('POST /api/events/[id]/masquer — échec:', error.message)
    return NextResponse.json({ error: 'Impossible de ranger cet événement pour l\u2019instant.' }, { status: 500 })
  }
  return NextResponse.json({ ok: true, masque })
}
