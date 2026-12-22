// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { NextResponse } from 'next/server'
import { supprimerParcours } from '@/lib/question-engine/stockage'
import { impactEffacement, verifierTransferts } from '@/lib/effacement-profil'
import { DEFAULT_WEIGHTS } from '@/lib/iris/pareto-engine'

// ─── DELETE /api/profile/delete ────────────────────────────────────────────────
// Ne supprime jamais le compte ni son historique — réinitialise le profil
// (nom, préférences, contraintes) mais garde le Rᵢ et l'historique de compensation
// intacts, rattachés au même compte. La personne peut se reconnecter normalement
// plus tard avec le même email ; elle retrouvera juste un profil à reconfigurer,
// pas un Rᵢ remis à zéro par un aller-retour suppression/réinscription.
//
// body attendu : { groupTransfers: {groupId, newOwnerId}[], eventTransfers: {eventId, newOrganizerId}[] }

export async function DELETE(request: Request) {
  const supabase      = await createClient()
  const adminSupabase = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })

  const corps = await request.json().catch(() => ({}))
  const groupTransfers = Array.isArray(corps?.groupTransfers) ? corps.groupTransfers : []
  const eventTransfers = Array.isArray(corps?.eventTransfers) ? corps.eventTransfers : []

  // Chaque groupe ou événement qui a un repreneur possible doit en recevoir un,
  // choisi parmi eux. Ceux qui n'en ont aucun (seul membre actif, invités hors
  // groupe) restent à la personne : son compte n'est pas supprimé. Avant, la
  // route refusait ce cas, que le site laissait pourtant confirmer : l'effacement
  // échouait alors sans message.
  const verifies = verifierTransferts(await impactEffacement(adminSupabase, user.id), groupTransfers, eventTransfers)
  if ('erreur' in verifies) return NextResponse.json({ error: verifies.erreur }, { status: 400 })

  // Applique les transferts
  for (const t of verifies.groupes) {
    await adminSupabase.from('groups').update({ owner_id: t.newOwnerId }).eq('id', t.groupId).eq('owner_id', user.id)
  }
  for (const t of verifies.evenements) {
    await adminSupabase.from('events').update({ created_by: t.newOrganizerId }).eq('id', t.eventId).eq('created_by', user.id)
  }

  // Les réponses au jeu de préférences (Question Engine) révèlent les goûts :
  // elles partent avec les préférences. Elles ne jouent pas sur le Rᵢ.
  try {
    await supprimerParcours(adminSupabase, user.id)
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 })
  }

  // Réinitialise le profil — le Rᵢ (utility_history) et l'historique de disponibilités/
  // activités ne sont volontairement PAS touchés, pour ne jamais permettre de repartir
  // à un coefficient neutre via un aller-retour suppression/réinscription.
  const { error } = await adminSupabase
    .from('users')
    .update({
      display_name:     null,
      activity_prefs:    {},
      hard_constraints:  {},
      home_lat:          null,
      home_lng:          null,
      zone:              null,
      transport:         null,
      budget:            null,
      // Poids, niveau social et distance restaient ceux d'avant : ce sont aussi
      // des préférences. Valeurs par défaut du moteur plutôt que null, le
      // schéma de la table n'étant pas dans le dépôt.
      weights:           DEFAULT_WEIGHTS,
      social_level:      3,
      distance_max:      15,
      onboarding_done:   false,
    })
    .eq('id', user.id)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ ok: true })
}
