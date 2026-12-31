// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

// Règles communes à l'ajout, la modification et le retrait d'une activité.
// Côté serveur seulement.

import { NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { PHASE_DISPONIBILITES_CLOSES, dateRetenueDe, participation } from '@/lib/iris/participation'

/** Dernière phase où la liste des activités peut changer. */
export const PHASE_ACTIVITES = 3

/**
 * Réponse d'erreur si la liste ne peut plus changer, ou null.
 *
 * Une fois la liste validée, les scores deviennent visibles : modifier une
 * activité (son coût, ses contraintes) permettrait de peser dessus.
 * `participer` : exige aussi de participer encore à l'événement. Retirer sa
 * propre proposition ne le demande pas.
 */
export async function refusListeActivites(
  admin: SupabaseClient, eventId: string, userId: string, participer: boolean,
): Promise<NextResponse | null> {
  const { data: evenement } = await admin
    .from('events').select('phase, created_by, selected_date').eq('id', eventId).single()
  if (!evenement) return NextResponse.json({ error: 'Événement introuvable' }, { status: 404 })
  if (evenement.phase > PHASE_ACTIVITES) {
    return NextResponse.json({ error: 'La liste des activités est close.' }, { status: 409 })
  }
  if (participer && evenement.phase >= PHASE_DISPONIBILITES_CLOSES) {
    const { data: mesLignes } = await admin
      .from('availabilities').select('date, status').eq('event_id', eventId).eq('user_id', userId)
    const statut = participation({
      phase: evenement.phase,
      organisateur: evenement.created_by === userId,
      dateRetenue: dateRetenueDe(evenement.selected_date),
      lignes: mesLignes ?? [],
    })
    if (statut !== 'participant') {
      return NextResponse.json({ error: 'Tu ne participes pas à cet événement : tu ne peux plus y proposer ni modifier d’activité.' }, { status: 403 })
    }
  }
  return null
}

/**
 * Inscrit un sous-type au catalogue partagé et dans le profil de l'auteur, qui
 * hérite de sa note du type parent (50 s'il ne l'a pas noté).
 */
export async function enregistrerSousType(
  admin: SupabaseClient, userId: string, typeParent: string, sousType: string,
): Promise<void> {
  // 23505 : le sous-type existe déjà, cas normal de réutilisation.
  const { error } = await admin
    .from('activity_subtypes')
    .insert({ parent_type: typeParent, name: sousType, created_by: userId })
  if (error && error.code !== '23505') {
    console.error('Erreur enregistrement catalogue sous-types:', error)
  }

  const { data: profil } = await admin.from('users').select('activity_prefs').eq('id', userId).single()
  const prefs = (profil?.activity_prefs ?? {}) as Record<string, number>
  if (prefs[sousType] === undefined) {
    await admin
      .from('users')
      .update({ activity_prefs: { ...prefs, [sousType]: prefs[typeParent] ?? 50 } })
      .eq('id', userId)
  }
}
