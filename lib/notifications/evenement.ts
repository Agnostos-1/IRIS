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

type EvenementNotifie = {
  id: string; name: string; phase: number; created_by: string; selected_date: unknown
  group_id: string | null; group_ids: unknown; invited_member_ids: string[] | null; extra_emails: unknown
}

/**
 * Personnes concernées : avant la clôture des disponibilités, tous les invités ;
 * après, ceux qui participent encore (lib/iris/participation.ts).
 */
export async function personnesConcernees(admin: SupabaseClient, ev: EvenementNotifie): Promise<string[]> {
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
    return [...ids]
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
  const adresses = enTableau(ev.extra_emails)
  if (adresses.length > 0) {
    const { data: extras, error: e } = await admin.from('users').select('id').in('email', adresses)
    if (e) throw new Error(e.message)
    extras?.forEach(u => ids.add(u.id))
  }
  return [...ids]
}

/** L'auteur de l'action n'est pas prévenu : il vient de la faire. */
export async function prevenirEtape(
  admin: SupabaseClient, evenementId: string, etape: Etape, auteurId: string,
): Promise<number> {
  const { data: ev, error } = await admin
    .from('events').select(`${COLONNES_ACCES}, name, phase, selected_date`).eq('id', evenementId).single()
  if (error || !ev) throw new Error(error?.message ?? 'Événement introuvable')
  const evenement = ev as unknown as EvenementNotifie
  const destinataires = (await personnesConcernees(admin, evenement)).filter(id => id !== auteurId)
  const { corps, page } = texte(etape)
  return notifier(admin, destinataires, 'etapes', {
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
  admin: SupabaseClient, evenementId: string, etape: Etape, auteurId: string,
): void {
  after(async () => {
    try {
      await prevenirEtape(admin, evenementId, etape, auteurId)
    } catch (e) {
      console.error('Notification d’étape impossible :', evenementId, etape.nom, e)
    }
  })
}
