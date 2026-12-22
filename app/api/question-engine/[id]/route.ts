// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { agir, lireAction, lireRecapitulatif, versHttp } from '@/lib/question-engine/stockage'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// ─── GET /api/question-engine/[id] ───────────────────────────────────────────
// Récapitulatif d'une partie de la personne connectée : changements proposés
// (comparés au profil actuel) et décision déjà prise, s'il y en a une.

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  if (!UUID.test(id)) return NextResponse.json({ error: 'Parcours introuvable', code: 'introuvable' }, { status: 404 })

  return versHttp(await lireRecapitulatif(createAdminClient(), user.id, id))
}

// ─── POST /api/question-engine/[id] ──────────────────────────────────────────
// Action sur un parcours de la personne connectée. body :
//   { action: 'repondre', question, reponse } — la question doit être celle attendue
//   { action: 'annuler' }                     — retire la dernière réponse
//   { action: 'terminer' }                    — clôt le parcours (réponses gardées)
//   { action: 'appliquer', acceptes }         — écrit dans le profil les lignes acceptées
//                                               ({ clé: valeur affichée }) et clôt le parcours
// → état du parcours après l'action. Erreurs : { error, code, etat? } ; en cas
// de 409, `etat` permet au client de se recaler sur la question attendue.

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  if (!UUID.test(id)) return NextResponse.json({ error: 'Parcours introuvable', code: 'introuvable' }, { status: 404 })

  const action = lireAction(await request.json().catch(() => null))
  if (!action) return NextResponse.json({ error: 'Action invalide', code: 'action' }, { status: 400 })

  return versHttp(await agir(createAdminClient(), user.id, id, action))
}
