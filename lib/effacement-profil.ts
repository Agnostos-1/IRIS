// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

// Effacement du profil : ce qu'il faut transmettre avant, et à qui.
//
// L'effacement ne supprime pas le compte (voir /api/profile/delete) : la
// personne garde ses groupes et ses événements. Elle peut toutefois en confier
// la responsabilité à quelqu'un d'autre avant de partir. Une seule définition
// des repreneurs possibles sert à la fois à les proposer
// (/api/profile/deletion-impact) et à vérifier le choix reçu
// (/api/profile/delete) : sans cette vérification, on pouvait confier un
// groupe ou un événement à n'importe quel compte.

import type { SupabaseClient } from '@supabase/supabase-js'

export interface Repreneur { id: string; displayName: string }
export interface AReprendre { id: string; name: string; candidates: Repreneur[] }
export interface ImpactEffacement { groups: AReprendre[]; events: AReprendre[] }

type Membre = { user_id: string; users: unknown }
type Utilisateur = { id: string; display_name: string | null; email: string }

function repreneurs(membres: Membre[], exclu: string, retenir: (id: string) => boolean = () => true): Repreneur[] {
  const vus = new Set<string>()
  return membres
    .filter(m => m.user_id !== exclu && retenir(m.user_id))
    .map(m => m.users as Utilisateur | null)
    .filter((u): u is Utilisateur => !!u)
    .filter(u => { if (vus.has(u.id)) return false; vus.add(u.id); return true })
    .map(u => ({ id: u.id, displayName: u.display_name ?? u.email.split('@')[0] }))
}

/**
 * Groupes que la personne possède, et événements qu'elle organise ni conclus
 * ni annulés, avec pour chacun les membres actifs qui peuvent les reprendre.
 * Une liste vide veut dire qu'il n'y a personne : la personne en reste alors
 * responsable.
 */
export async function impactEffacement(admin: SupabaseClient, userId: string): Promise<ImpactEffacement> {
  const { data: groupesPossedes } = await admin
    .from('groups')
    .select('id, name')
    .eq('owner_id', userId)
    // Un groupe supprimé (archivé) n'a plus à être confié à quelqu'un.
    .is('deleted_at', null)

  const groups = await Promise.all((groupesPossedes ?? []).map(async g => {
    const { data: membres } = await admin
      .from('group_members')
      .select('user_id, users(id, display_name, email)')
      .eq('group_id', g.id)
      .eq('status', 'active')
    return { id: g.id as string, name: g.name as string, candidates: repreneurs(membres ?? [], userId) }
  }))

  const { data: evenements } = await admin
    .from('events')
    .select('id, name, group_id, group_ids, invited_member_ids')
    .eq('created_by', userId)
    .is('cancelled_at', null)
    .lt('phase', 7)

  const events = await Promise.all((evenements ?? []).map(async ev => {
    const groupIds: string[] = ev.group_ids?.length ? ev.group_ids : (ev.group_id ? [ev.group_id] : [])
    const { data: membres } = groupIds.length > 0
      ? await admin.from('group_members').select('user_id, users(id, display_name, email)').in('group_id', groupIds).eq('status', 'active')
      : { data: [] as Membre[] }
    const invites: Set<string> | null = ev.invited_member_ids?.length ? new Set(ev.invited_member_ids) : null
    return {
      id: ev.id as string,
      name: ev.name as string,
      candidates: repreneurs(membres ?? [], userId, id => !invites || invites.has(id)),
    }
  }))

  return { groups, events }
}

/**
 * Vérifie les transferts demandés contre l'impact calculé. Chaque groupe ou
 * événement qui a des repreneurs possibles doit en recevoir un, choisi parmi
 * eux ; ceux qui n'en ont pas restent à la personne.
 */
export function verifierTransferts(
  impact: ImpactEffacement,
  transfertsGroupes: { groupId: string; newOwnerId: string }[],
  transfertsEvenements: { eventId: string; newOrganizerId: string }[],
): { groupes: { groupId: string; newOwnerId: string }[]; evenements: { eventId: string; newOrganizerId: string }[] } | { erreur: string } {
  const groupes: { groupId: string; newOwnerId: string }[] = []
  for (const g of impact.groups) {
    if (g.candidates.length === 0) continue
    const t = transfertsGroupes.find(x => x.groupId === g.id)
    if (!t) return { erreur: `Choisis qui reprend le groupe « ${g.name} ».` }
    if (!g.candidates.some(c => c.id === t.newOwnerId)) {
      return { erreur: `La personne choisie ne peut pas reprendre le groupe « ${g.name} ».` }
    }
    groupes.push({ groupId: g.id, newOwnerId: t.newOwnerId })
  }
  const evenements: { eventId: string; newOrganizerId: string }[] = []
  for (const e of impact.events) {
    if (e.candidates.length === 0) continue
    const t = transfertsEvenements.find(x => x.eventId === e.id)
    if (!t) return { erreur: `Choisis qui reprend l\u2019événement « ${e.name} ».` }
    if (!e.candidates.some(c => c.id === t.newOrganizerId)) {
      return { erreur: `La personne choisie ne peut pas reprendre l\u2019événement « ${e.name} ».` }
    }
    evenements.push({ eventId: e.id, newOrganizerId: t.newOrganizerId })
  }
  return { groupes, evenements }
}
