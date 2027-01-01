// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

// Notifications d'avancée d'un événement : qui prévenir, et avec quels mots.
// Côté serveur seulement.

import { after } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { COLONNES_ACCES, enTableau, groupesDe } from '@/lib/iris/acces-evenement'
import { DATE_REGLAGES, PHASE_DISPONIBILITES_CLOSES, dateRetenueDe, participation } from '@/lib/iris/participation'
import { formaterJour } from '@/lib/iris/quorum'
import { notifier } from './envoi'

export type Etape =
  | { nom: 'activites'; date: string }
  | { nom: 'finalistes' }
  | { nom: 'vote' }
  | { nom: 'resultat'; activites: string[] }
  | { nom: 'aucunVainqueur' }
  | { nom: 'reouverture' }
  | { nom: 'annulation' }

function texte(etape: Etape): { corps: string; page: string } {
  switch (etape.nom) {
    case 'activites':      return { corps: `Date retenue : ${formaterJour(etape.date)}. Propose des activités.`, page: '/activites' }
    case 'finalistes':     return { corps: 'Les scénarios sont prêts. Découvre les finalistes.', page: '/filtre' }
    case 'vote':           return { corps: 'Le vote est ouvert. À toi de classer les finalistes.', page: '/vote' }
    case 'resultat':       return { corps: `C’est décidé : ${etape.activites.join(' + ')}.`, page: '/resultats' }
    case 'aucunVainqueur': return { corps: 'Le groupe n’a retenu aucun scénario. Propose d’autres activités.', page: '/resultats' }
    case 'reouverture':    return { corps: 'Les activités sont rouvertes. Tu peux en proposer d’autres.', page: '/activites' }
    case 'annulation':     return { corps: 'L’événement est annulé.', page: '' }
  }
}

export type EvenementNotifie = {
  id: string; name: string; phase: number; created_by: string; selected_date: unknown
  group_id: string | null; group_ids: unknown; invited_member_ids: string[] | null; extra_emails: unknown
}

/**
 * Personnes concernées : avant la clôture des disponibilités, tous les invités ;
 * après, ceux qui participent encore (lib/iris/participation.ts).
 * `sansCompte` : adresses invitées qui n'ont pas encore de compte.
 */
export async function personnesConcernees(
  admin: SupabaseClient, ev: EvenementNotifie,
): Promise<{ ids: string[]; sansCompte: string[] }> {
  const { data: lignes, error } = await admin
    .from('availabilities').select('user_id, date, status').eq('event_id', ev.id)
  if (error) throw new Error(error.message)
  const parPersonne = new Map<string, { date: string; status: string }[]>()
  for (const l of lignes ?? []) {
    parPersonne.set(l.user_id, [...(parPersonne.get(l.user_id) ?? []), l])
  }

  const ids = new Set<string>([ev.created_by])
  if (ev.phase >= PHASE_DISPONIBILITES_CLOSES) {
    for (const [userId, siennes] of parPersonne) {
      const statut = participation({
        phase: ev.phase, organisateur: false, dateRetenue: dateRetenueDe(ev.selected_date), lignes: siennes,
      })
      if (statut === 'participant') ids.add(userId)
    }
    return { ids: [...ids], sansCompte: [] }
  }

  for (const [userId, siennes] of parPersonne) {
    if (siennes.some(l => l.date !== DATE_REGLAGES)) ids.add(userId)
  }
  const groupes = groupesDe(ev)
  if (ev.invited_member_ids?.length) {
    ev.invited_member_ids.forEach(id => ids.add(id))
  } else if (groupes.length > 0) {
    const { data: membres, error: e } = await admin
      .from('group_members').select('user_id').in('group_id', groupes).in('status', ['active', 'invited'])
    if (e) throw new Error(e.message)
    membres?.forEach(m => ids.add(m.user_id))
  }
  let sansCompte = [...new Set(enTableau(ev.extra_emails).map(a => a.trim()))]
  if (sansCompte.length > 0) {
    // Casse ignorée, comme pour l'accès à l'événement.
    const { data: extras, error: e } = await admin
      .from('users').select('id, email').in('email', [...new Set(sansCompte.flatMap(a => [a, a.toLowerCase()]))])
    if (e) throw new Error(e.message)
    extras?.forEach(u => ids.add(u.id))
    const avecCompte = new Set((extras ?? []).map(u => u.email?.toLowerCase()))
    sansCompte = sansCompte.filter(a => !avecCompte.has(a.toLowerCase()))
  }
  return { ids: [...ids], sansCompte }
}

/** Retire celles qui ont masqué l'événement : elles ne veulent plus le voir. */
export async function sansMasques(admin: SupabaseClient, evenementId: string, userIds: string[]): Promise<string[]> {
  if (userIds.length === 0) return userIds
  const { data, error } = await admin
    .from('evenements_masques').select('user_id').eq('event_id', evenementId).in('user_id', userIds)
  if (error) throw new Error(error.message)
  const masques = new Set((data ?? []).map(m => m.user_id))
  return userIds.filter(id => !masques.has(id))
}

async function lireEvenement(admin: SupabaseClient, id: string) {
  const { data, error } = await admin
    .from('events').select(`${COLONNES_ACCES}, name, phase, selected_date, cancelled_at`).eq('id', id).single()
  if (error || !data) throw new Error(error?.message ?? 'Événement introuvable')
  return data as unknown as EvenementNotifie & { cancelled_at: string | null }
}

/** L'auteur de l'action n'est pas prévenu : il vient de la faire. Aucun auteur pour la tâche du matin. */
export async function prevenirEtape(
  admin: SupabaseClient, evenementId: string, etape: Etape, auteurId: string | null,
): Promise<void> {
  const evenement = await lireEvenement(admin, evenementId)
  const { ids } = await personnesConcernees(admin, evenement)
  const destinataires = await sansMasques(admin, evenementId, ids.filter(id => id !== auteurId))
  const { corps, page } = texte(etape)
  await notifier(admin, destinataires, 'etapes', {
    titre: evenement.name,
    corps,
    url: `/app/evenements/${evenement.id}${page}`,
    etiquette: `evenement-${evenement.id}`,
  })
}

/**
 * À appeler dans une route, une fois l'étape enregistrée. L'envoi a lieu après
 * la réponse : personne n'attend, et Vercel garde la fonction en vie jusqu'au bout.
 */
export function prevenirApresReponse(
  admin: SupabaseClient, evenementId: string, etape: Etape, auteurId: string | null,
): void {
  after(async () => {
    try {
      await prevenirEtape(admin, evenementId, etape, auteurId)
    } catch (e) {
      console.error('Notification d’étape impossible :', evenementId, etape.nom, e)
    }
  })
}

/**
 * Après une première réponse : prévient l'organisateur si plus personne
 * d'autre n'est attendu. D'autres peuvent encore arriver par le lien
 * d'invitation, ce que le message rappelle.
 */
export function prevenirSiToutesReponses(admin: SupabaseClient, evenementId: string, auteurId: string): void {
  after(async () => {
    try {
      const ev = await lireEvenement(admin, evenementId)
      // L'organisateur qui répond le dernier a la page sous les yeux.
      if (ev.cancelled_at || ev.phase >= PHASE_DISPONIBILITES_CLOSES || ev.created_by === auteurId) return
      const [{ ids, sansCompte }, { data: lignes, error }] = await Promise.all([
        personnesConcernees(admin, ev),
        admin.from('availabilities').select('user_id').eq('event_id', evenementId).eq('submitted', true),
      ])
      if (error) throw new Error(error.message)
      const ontRepondu = new Set((lignes ?? []).map(l => l.user_id))
      const attendus = ids.filter(id => !ontRepondu.has(id))
      if (sansCompte.length > 0 || attendus.some(id => id !== ev.created_by)) return
      await notifier(admin, await sansMasques(admin, evenementId, [ev.created_by]), 'organisation', {
        titre: ev.name,
        corps: attendus.length > 0
          ? 'Tous les invités ont répondu. Il ne manque plus que ta réponse.'
          : `Tous les invités ont répondu (${ids.length} réponses). Tu peux clôturer, ou attendre d’autres arrivées.`,
        url: `/app/evenements/${evenementId}`,
        etiquette: `evenement-${evenementId}`,
      })
    } catch (e) {
      console.error('Notification « tous ont répondu » impossible :', evenementId, e)
    }
  })
}
