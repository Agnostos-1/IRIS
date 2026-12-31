// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

// Groupes, vus depuis l'appli : la liste des miens et le détail d'un groupe.
//
// Les adresses email des membres ne sortent pas d'ici : l'appli montre leur
// nom affiché, ou à défaut le début de leur adresse, comme ailleurs dans
// l'appli. Le code d'invitation n'est envoyé qu'au propriétaire, seul à
// pouvoir inviter (comme sur le site).

import type { SupabaseClient } from '@supabase/supabase-js'
import { computeFairnessBreakdown } from '@/lib/iris/pareto-engine'
import { dateRetenueDe, participation, PHASE_DISPONIBILITES_CLOSES, type LigneDisponibilite } from '@/lib/iris/participation'

export type StatutMembre = 'active' | 'invited'

export interface ResumeGroupe {
  id: string
  name: string
  description: string | null
  /** Membres actifs, propriétaire compris. */
  memberCount: number
  isOwner: boolean
  /** Mon statut : 'invited' tant que je n'ai pas accepté. */
  myStatus: StatutMembre
}

export interface EvenementDuGroupe {
  id: string
  name: string
  phase: number
  dateLabel: string | null
  /** en_cours : avant la conclusion ; a_venir : conclu, date à venir ; passe : le reste. */
  etat: 'en_cours' | 'a_venir' | 'passe'
  /** Pour un événement rangé dans « passe » : pourquoi. */
  raison: 'annule' | 'non_participant' | 'termine' | null
}

export interface DetailGroupe {
  group: {
    id: string
    name: string
    description: string | null
    isOwner: boolean
    myStatus: StatutMembre
    /** Seulement pour le propriétaire. */
    inviteCode: string | null
  }
  members: { displayName: string; status: StatutMembre; isMe: boolean; isOwner: boolean }[]
  events: EvenementDuGroupe[]
  /** Coefficient d'équité dans ce groupe ; null sans historique. */
  riGroup: number | null
}

type Utilisateur = { id: string; display_name: string | null; email: string | null }
export const nomAffiche = (u: Utilisateur | null) =>
  u?.display_name?.trim() || u?.email?.split('@')[0] || 'Membre sans nom'

function versListe(v: unknown): string[] {
  if (Array.isArray(v)) return v
  if (typeof v === 'string') { try { const p = JSON.parse(v); return Array.isArray(p) ? p : [] } catch { return [] } }
  return []
}

/** Groupes que je possède, où je suis actif, ou où l'on m'a invité. */
export async function mesGroupes(admin: SupabaseClient, userId: string): Promise<ResumeGroupe[]> {
  const { data: possedes } = await admin.from('groups').select('id').eq('owner_id', userId)
  const { data: adhesions } = await admin
    .from('group_members').select('group_id, status').eq('user_id', userId).in('status', ['active', 'invited'])

  const statuts = new Map<string, StatutMembre>()
  for (const a of adhesions ?? []) statuts.set(a.group_id, a.status as StatutMembre)
  for (const g of possedes ?? []) statuts.set(g.id, 'active')
  const ids = [...statuts.keys()]
  if (ids.length === 0) return []

  const { data: groupes } = await admin
    .from('groups').select('id, name, description, owner_id, created_at').in('id', ids)
    // Un groupe supprimé (archivé, lib/groupes-sortie.ts) n'est plus listé.
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
  const { data: actifs } = await admin
    .from('group_members').select('group_id').in('group_id', ids).eq('status', 'active')

  return (groupes ?? []).map(g => ({
    id: g.id,
    name: g.name,
    description: g.description ?? null,
    memberCount: (actifs ?? []).filter(m => m.group_id === g.id).length,
    isOwner: g.owner_id === userId,
    myStatus: statuts.get(g.id) ?? 'active',
  }))
}

/**
 * Parmi ces groupes, ceux avec lesquels je peux organiser : je les possède ou
 * j'en suis membre actif. Être seulement invité ne suffit pas.
 */
export async function groupesOuJOrganise(admin: SupabaseClient, groupIds: string[], userId: string): Promise<Set<string>> {
  const [possedes, adhesions] = await Promise.all([
    admin.from('groups').select('id').eq('owner_id', userId).in('id', groupIds),
    admin.from('group_members').select('group_id').eq('user_id', userId).eq('status', 'active').in('group_id', groupIds),
  ])
  const erreur = possedes.error ?? adhesions.error
  if (erreur) throw new Error(erreur.message)
  const candidats = [...new Set([...(possedes.data ?? []).map(g => g.id), ...(adhesions.data ?? []).map(a => a.group_id)])]
  return new Set(await sansGroupesArchives(admin, candidats))
}

/**
 * Retire les groupes supprimés (archivés, lib/groupes-sortie.ts) : on ne peut
 * plus créer d'événement avec eux, ni les reprendre en dupliquant.
 */
export async function sansGroupesArchives(admin: SupabaseClient, groupIds: string[]): Promise<string[]> {
  if (groupIds.length === 0) return []
  const { data, error } = await admin.from('groups').select('id').in('id', groupIds).is('deleted_at', null)
  if (error) throw new Error(error.message)
  const actifs = new Set((data ?? []).map(g => g.id))
  return groupIds.filter(id => actifs.has(id))
}

/** Personne d'un groupe, telle qu'on la choisit à la création d'un événement. */
export interface PersonneDuGroupe {
  id: string
  displayName: string
}

/**
 * Les autres membres (actifs ou invités) de mes groupes, par groupe et par
 * ordre alphabétique, pour choisir qui convier à un événement. Sans leurs
 * adresses, et sans moi : l'organisateur participe toujours.
 */
export async function autresMembres(
  admin: SupabaseClient,
  groupIds: string[],
  userId: string,
): Promise<Record<string, PersonneDuGroupe[]>> {
  const parGroupe: Record<string, PersonneDuGroupe[]> = Object.fromEntries(groupIds.map(id => [id, []]))
  if (groupIds.length === 0) return parGroupe
  const { data, error } = await admin
    .from('group_members').select('group_id, user_id, users(id, display_name, email)')
    .in('group_id', groupIds).in('status', ['active', 'invited']).neq('user_id', userId)
  if (error) throw new Error(error.message)
  for (const m of data ?? []) {
    const liste = parGroupe[m.group_id]
    if (!m.users || !liste || liste.some(p => p.id === m.user_id)) continue
    liste.push({ id: m.user_id, displayName: nomAffiche(m.users as unknown as Utilisateur) })
  }
  for (const liste of Object.values(parGroupe)) liste.sort((a, b) => a.displayName.localeCompare(b.displayName, 'fr'))
  return parGroupe
}

/** Jour courant à Paris, au format AAAA-MM-JJ, pour comparer aux dates retenues. */
function aujourdhuiParis(): string {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' })
}

/**
 * Détail d'un groupe, ou null si je n'y ai pas accès : il faut en être le
 * propriétaire, ou y être actif ou invité. Un membre qui a refusé n'y a plus
 * accès (le site, lui, le laisse encore voir la page).
 */
export async function detailGroupe(
  admin: SupabaseClient,
  groupId: string,
  utilisateur: { id: string },
): Promise<DetailGroupe | null> {
  const { data: groupe } = await admin
    .from('groups').select('id, name, description, owner_id, invite_code').eq('id', groupId).is('deleted_at', null).maybeSingle()
  if (!groupe) return null

  const estProprietaire = groupe.owner_id === utilisateur.id
  const { data: membres } = await admin
    .from('group_members')
    .select('user_id, status, joined_at, invited_at, users(id, display_name, email)')
    .eq('group_id', groupId)
    .in('status', ['active', 'invited'])

  const moi = (membres ?? []).find(m => m.user_id === utilisateur.id)
  if (!estProprietaire && !moi) return null
  const monStatut: StatutMembre = estProprietaire ? 'active' : (moi!.status as StatutMembre)

  // Propriétaire d'abord, puis les actifs par ancienneté, puis les invités.
  const rang = (m: { user_id: string; status: string }) =>
    m.user_id === groupe.owner_id ? 0 : m.status === 'active' ? 1 : 2
  const tries = [...(membres ?? [])].sort((a, b) =>
    rang(a) - rang(b) || String(a.joined_at ?? a.invited_at ?? '').localeCompare(String(b.joined_at ?? b.invited_at ?? '')))

  // Événements du groupe : même fenêtre et même filtre que la page du site
  // (les 200 derniers, puis ceux liés au groupe, sans ceux dont je suis exclu).
  const { data: recents } = await admin
    .from('events')
    .select('id, name, phase, created_by, selected_date, proposed_dates, cancelled_at, invited_member_ids, group_id, group_ids')
    .order('created_at', { ascending: false })
    .limit(200)
  const duGroupe = (recents ?? []).filter(e =>
    (e.group_id === groupId || versListe(e.group_ids).includes(groupId))
    && (!e.invited_member_ids?.length || e.invited_member_ids.includes(utilisateur.id) || e.created_by === utilisateur.id))

  const closIds = duGroupe.filter(e => (e.phase ?? 0) >= PHASE_DISPONIBILITES_CLOSES).map(e => e.id)
  const { data: lignes } = closIds.length > 0
    ? await admin.from('availabilities').select('event_id, date, status').eq('user_id', utilisateur.id).in('event_id', closIds)
    : { data: [] }
  const lignesDe = (id: string) =>
    ((lignes ?? []) as (LigneDisponibilite & { event_id: string })[]).filter(l => l.event_id === id)

  const jour = aujourdhuiParis()
  const events: EvenementDuGroupe[] = duGroupe.map(e => {
    const phase = (e.phase as number) ?? 0
    const dateRetenue = dateRetenueDe(e.selected_date)
    const maParticipation = participation({
      phase, organisateur: e.created_by === utilisateur.id, dateRetenue, lignes: lignesDe(e.id),
    })
    const passee = dateRetenue != null && dateRetenue < jour
    const selection = e.selected_date as { date?: string; label?: string } | null
    const premiere = Array.isArray(e.proposed_dates) && e.proposed_dates.length > 0
      ? (typeof e.proposed_dates[0] === 'string' ? e.proposed_dates[0] : (e.proposed_dates[0] as { label?: string; date?: string })?.label ?? (e.proposed_dates[0] as { date?: string })?.date ?? null)
      : null
    let etat: EvenementDuGroupe['etat'] = 'passe'
    let raison: EvenementDuGroupe['raison'] = null
    if (e.cancelled_at) raison = 'annule'
    else if (maParticipation !== 'participant') raison = 'non_participant'
    else if (passee) raison = 'termine'
    else etat = phase >= 7 ? 'a_venir' : 'en_cours'
    return {
      id: e.id, name: e.name, phase,
      dateLabel: selection?.label ?? selection?.date ?? premiere,
      etat, raison,
    }
  })

  const equite = await computeFairnessBreakdown(admin, utilisateur.id, groupId)

  return {
    group: {
      id: groupe.id,
      name: groupe.name,
      description: groupe.description ?? null,
      isOwner: estProprietaire,
      myStatus: monStatut,
      inviteCode: estProprietaire ? (groupe.invite_code ?? null) : null,
    },
    members: tries.map(m => ({
      displayName: nomAffiche(m.users as unknown as Utilisateur | null),
      status: m.status as StatutMembre,
      isMe: m.user_id === utilisateur.id,
      isOwner: m.user_id === groupe.owner_id,
    })),
    events,
    riGroup: equite.hasHistory ? equite.riGroup : null,
  }
}

/** Accepte une invitation à un groupe. Renvoie false s'il n'y en avait pas. */
export async function accepterInvitationGroupe(admin: SupabaseClient, groupId: string, userId: string): Promise<boolean> {
  const { data } = await admin
    .from('group_members')
    .update({ status: 'active', joined_at: new Date().toISOString() })
    .eq('group_id', groupId)
    .eq('user_id', userId)
    .eq('status', 'invited')
    .select('id')
  return (data ?? []).length > 0
}
