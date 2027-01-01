// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { NextResponse } from 'next/server'
import { envoyerAuxAppareils } from '@/lib/notifications/envoi'

// POST /api/notifications/test : une notification d'essai, sur cet appareil.
export async function POST(req: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  const { endpoint } = await req.json().catch(() => ({}))
  if (typeof endpoint !== 'string') return NextResponse.json({ error: 'Appareil inconnu.' }, { status: 400 })

  const admin = createAdminClient()
  const { data: appareils, error } = await admin
    .from('push_abonnements').select('endpoint, p256dh, auth').eq('user_id', user.id).eq('endpoint', endpoint)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  const joints = await envoyerAuxAppareils(admin, appareils ?? [], {
    titre: 'IRIS', corps: 'Les notifications fonctionnent sur cet appareil.', url: '/app/plus', etiquette: 'essai',
  })
  if (joints.length === 0) {
    return NextResponse.json({ error: 'L’envoi a échoué. Désactive les notifications, puis réactive-les.' }, { status: 502 })
  }
  return NextResponse.json({ ok: true })
}
