// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

// Quitter un groupe, passer la main, le supprimer (31/12/2026).
//
// Supprimer, c'est archiver (groups.deleted_at, SQL du 31/12/2026) : le groupe
// disparaît des listes et son lien d'invitation ne marche plus, mais ses
// événements, leurs réponses et l'historique d'équité restent intacts. Les
// adhésions sont gardées : elles donnent toujours accès aux événements du
// groupe (lib/iris/acces-evenement.ts), y compris à un événement en cours.
//
// Quitter, c'est retirer sa ligne de group_members. On ne voit plus alors les
// événements du groupe, sauf ceux où l'on est convié nommément
// (invited_member_ids) ou auxquels on a déjà répondu. L'historique d'équité
// reste : un départ suivi d'un retour ne remet pas le coefficient à zéro.

import type { SupabaseClient } from '@supabase/supabase-js'

export interface Repreneur { id: string; displayName: string }

type Resultat = { ok: true } | { ok: false; statut: number; erreur: string }
const refus = (statut: number, erreur: string): Resultat => ({ ok: false, statut, erreur })

type Utilisateur = { display_name: string | null; email: string | null }
const nomAffiche = (u: Utilisateur | null) =>
  u?.display_name?.trim() || u?.email?.split('@')[0] || 'Membre sans nom'

/** Le groupe s'il existe et n'est pas archivé. */
async function groupeActif(admin: SupabaseClient, groupId: string) {
  const { data, error } = await admin
    .from('groups').select('id, owner_id').eq('id', groupId).is('deleted_at', null).maybeSingle()
  if (error) throw new Error(error.message)
  return data
}

/** Membres actifs à qui le propriétaire peut passer la main (lui exclu). */
export async function repreneursPossibles(admin: SupabaseClient, groupId: string, proprietaireId: string): Promise<Repreneur[]> {
  const { data, error } = await admin
    .from('group_members')
    .select('user_id, users(display_name, email)')
    .eq('group_id', groupId)
    .eq('status', 'active')
    .neq('user_id', proprietaireId)
  if (error) throw new Error(error.message)
  return (data ?? []).map(m => ({ id: m.user_id, displayName: nomAffiche(m.users as unknown as Utilisateur | null) }))
}

/**
 * Pour la page du groupe : ceux à qui passer la main, réservé au propriétaire.
 * null si la personne n'est pas propriétaire ou si le groupe n'existe plus.
 */
export async function repreneursPourProprietaire(admin: SupabaseClient, groupId: string, userId: string): Promise<Repreneur[] | null> {
  const groupe = await groupeActif(admin, groupId)
  if (!groupe || groupe.owner_id !== userId) return null
  return repreneursPossibles(admin, groupId, userId)
}

/**
 * Quitter un groupe. Un membre (actif ou invité) part simplement ; le
 * propriétaire doit nommer un repreneur parmi les membres actifs. S'il n'y en
 * a aucun, il ne peut que supprimer le groupe.
 */
export async function quitterGroupe(
  admin: SupabaseClient, groupId: string, userId: string, repreneurId?: string | null,
): Promise<Resultat> {
  const groupe = await groupeActif(admin, groupId)
  const { data: adhesion, error: erreurAdhesion } = await admin
    .from('group_members').select('id, status').eq('group_id', groupId).eq('user_id', userId).maybeSingle()
  if (erreurAdhesion) throw new Error(erreurAdhesion.message)
  const proprietaire = groupe?.owner_id === userId
  // Même réponse qu'un groupe inexistant pour qui n'en fait pas partie.
  if (!groupe || (!proprietaire && (!adhesion || !['active', 'invited'].includes(adhesion.status)))) {
    return refus(404, 'Groupe introuvable')
  }

  if (proprietaire) {
    if (!repreneurId) {
      return refus(400, 'Choisis à qui confier le groupe avant de le quitter.')
    }
    const candidats = await repreneursPossibles(admin, groupId, userId)
    if (!candidats.some(c => c.id === repreneurId)) {
      return refus(400, 'Le groupe ne peut être confié qu\u2019à l\u2019un de ses membres actifs.')
    }
    // Garde sur owner_id : deux départs simultanés ne doivent pas se croiser.
    const { data: transfert, error } = await admin
      .from('groups').update({ owner_id: repreneurId })
      .eq('id', groupId).eq('owner_id', userId).is('deleted_at', null)
      .select('id')
    if (error) throw new Error(error.message)
    if (!transfert?.length) return refus(409, 'Le groupe a changé entre-temps. Recharge la page.')
  }

  if (adhesion) {
    const { error } = await admin.from('group_members').delete().eq('id', adhesion.id)
    if (error) throw new Error(error.message)
  }
  return { ok: true }
}

/** Supprimer (archiver) un groupe : réservé à son propriétaire. */
export async function supprimerGroupe(admin: SupabaseClient, groupId: string, userId: string): Promise<Resultat> {
  const groupe = await groupeActif(admin, groupId)
  if (!groupe) return refus(404, 'Groupe introuvable')
  if (groupe.owner_id !== userId) {
    // Un membre apprend qu'il n'en a pas le droit ; un extérieur, rien de plus
    // que pour un groupe inexistant.
    const { data: adhesion, error } = await admin
      .from('group_members').select('status').eq('group_id', groupId).eq('user_id', userId).maybeSingle()
    if (error) throw new Error(error.message)
    return adhesion && ['active', 'invited'].includes(adhesion.status)
      ? refus(403, 'Seul le propriétaire peut supprimer le groupe.')
      : refus(404, 'Groupe introuvable')
  }
  const { error } = await admin
    .from('groups').update({ deleted_at: new Date().toISOString() })
    .eq('id', groupId).eq('owner_id', userId).is('deleted_at', null)
  if (error) throw new Error(error.message)
  return { ok: true }
}
