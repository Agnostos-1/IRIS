// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { NextResponse } from 'next/server'
import { adresseEnvoiValide, clePublique } from '@/lib/notifications/envoi'
import { estTypeNotification } from '@/lib/notifications/types'

/** Un téléphone et quelques navigateurs ; au-delà, les plus anciens sont oubliés. */
const APPAREILS_MAX = 10

const estCle = (v: unknown): v is string => typeof v === 'string' && /^[\w-]{10,200}=*$/.test(v)

async function utilisateur() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  return user
}
const nonAutorise = () => NextResponse.json({ error: 'Non autorisé' }, { status: 401 })

// GET : clé publique du serveur (null si les notifications ne sont pas
// configurées) et types désactivés.
export async function GET() {
  const user = await utilisateur()
  if (!user) return nonAutorise()
  const { data, error } = await createAdminClient()
    .from('notifications_reglages').select('desactivees').eq('user_id', user.id).maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ clePublique: clePublique(), desactivees: data?.desactivees ?? [] })
}

// POST : abonne cet appareil, ou le rattache au compte qui s'en sert maintenant.
export async function POST(req: Request) {
  const user = await utilisateur()
  if (!user) return nonAutorise()
  const { endpoint, keys } = await req.json().catch(() => ({}))
  if (!adresseEnvoiValide(endpoint) || !estCle(keys?.p256dh) || !estCle(keys?.auth)) {
    return NextResponse.json({ error: 'Ce navigateur n’est pas pris en charge.' }, { status: 400 })
  }
  const admin = createAdminClient()
  const { error } = await admin.from('push_abonnements').upsert({
    endpoint, user_id: user.id, p256dh: keys.p256dh, auth: keys.auth, vu_le: new Date().toISOString(),
  }, { onConflict: 'endpoint' })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const { data: anciens } = await admin
    .from('push_abonnements').select('endpoint').eq('user_id', user.id)
    .order('vu_le', { ascending: false }).range(APPAREILS_MAX, APPAREILS_MAX + 100)
  if (anciens?.length) {
    await admin.from('push_abonnements').delete().in('endpoint', anciens.map(a => a.endpoint))
  }
  return NextResponse.json({ ok: true })
}

// PUT : types désactivés, pour tous mes appareils.
export async function PUT(req: Request) {
  const user = await utilisateur()
  if (!user) return nonAutorise()
  const { desactivees } = await req.json().catch(() => ({}))
  if (!Array.isArray(desactivees) || !desactivees.every(estTypeNotification)) {
    return NextResponse.json({ error: 'Réglage inconnu.' }, { status: 400 })
  }
  const { error } = await createAdminClient()
    .from('notifications_reglages')
    .upsert({ user_id: user.id, desactivees: [...new Set(desactivees)] }, { onConflict: 'user_id' })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}

// DELETE : oublie cet appareil.
export async function DELETE(req: Request) {
  const user = await utilisateur()
  if (!user) return nonAutorise()
  const { endpoint } = await req.json().catch(() => ({}))
  if (typeof endpoint !== 'string') return NextResponse.json({ error: 'Appareil inconnu.' }, { status: 400 })
  const { error } = await createAdminClient()
    .from('push_abonnements').delete().eq('endpoint', endpoint).eq('user_id', user.id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
