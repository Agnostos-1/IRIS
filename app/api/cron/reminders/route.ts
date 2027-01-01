// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import { createAdminClient } from '@/lib/supabase/admin'
import { NextResponse } from 'next/server'
import { envoyerBilansQuorum } from '@/lib/email/bilan-quorum'
import { rappelerReponses, rappelerSorties, suivreVotes } from '@/lib/notifications/rappels'

// ─── GET /api/cron/reminders ──────────────────────────────────────────────────
// Déclenché chaque matin par Vercel Cron (cf. vercel.json) : bilan du quorum
// aux organisateurs, rappel de réponse à J-2, fin des votes, veille d'une sortie
// et demande d'avis le lendemain.

export async function GET(request: Request) {
  // Sans secret, n'importe qui pourrait déclencher les envois en boucle : en
  // production, la tâche refuse alors de tourner plutôt que de rester ouverte.
  const secret = process.env.CRON_SECRET
  const ouverte = !secret && process.env.NODE_ENV !== 'production'
  if (!ouverte && (!secret || request.headers.get('authorization') !== `Bearer ${secret}`)) {
    if (!secret) console.error('Tâche du matin refusée : CRON_SECRET absent.')
    return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  }

  const admin = createAdminClient()
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'
  const taches = {
    quorum:   () => envoyerBilansQuorum(admin, siteUrl),
    reponses: () => rappelerReponses(admin, siteUrl),
    votes:    () => suivreVotes(admin),
    sorties:  () => rappelerSorties(admin),
  }

  // Chacune à part : une panne de l'une ne doit pas priver des autres.
  const bilan: Record<string, unknown> = {}
  let echec = false
  for (const [nom, tache] of Object.entries(taches)) {
    try {
      bilan[nom] = await tache()
    } catch (e) {
      console.error(`Tâche du matin, ${nom} :`, e)
      bilan[nom] = 'échec'
      echec = true
    }
  }
  return NextResponse.json(bilan, { status: echec ? 500 : 200 })
}
