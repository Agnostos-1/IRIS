// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import { NextResponse } from 'next/server'

/**
 * Qui peut voir un événement.
 *
 * Les routes lisent la base avec le client administrateur, qui passe outre
 * les règles de la base : sans ce contrôle, n'importe quel compte connecté
 * qui connaissait l'identifiant d'un événement en lisait le détail (code
 * d'invitation compris), les participants, leurs réponses et les résultats.
 *
 * La règle reprend celles des listes d'événements, en prenant leur union
 * pour ne fermer la porte à personne qui voit aujourd'hui l'événement :
 *  — l'organisateur ;
 *  — le propriétaire ou un membre, actif ou invité, d'un des groupes liés
 *    (liste de l'application, api/events/mine) ;
 *  — une personne invitée nommément (invited_member_ids) ;
 *  — une personne invitée par email ou arrivée par le lien de l'événement :
 *    rejoindre par le lien ajoute son adresse à extra_emails ;
 *  — quiconque a déjà des réponses enregistrées pour l'événement. Depuis ce
 *    contrôle, seuls les précédents peuvent en avoir ; c'est un filet pour les
 *    participants plus anciens que extra_emails.
 *
 * Pour les autres, l'événement n'existe pas : 404, pas 403, pour ne pas
 * confirmer qu'un identifiant correspond à quelque chose.
 */

export interface Visiteur {
  id: string
  email?: string | null
}

export interface EvenementPourAcces {
  id: string
  created_by: string
  group_id?: string | null
  group_ids?: unknown
  invited_member_ids?: string[] | null
  extra_emails?: unknown
}

export const COLONNES_ACCES = 'id, created_by, group_id, group_ids, invited_member_ids, extra_emails'

/** Tableau stocké tantôt en vrai tableau, tantôt en texte JSON (voir le tableau de bord). */
export function enTableau(v: unknown): string[] {
  if (Array.isArray(v)) return v.filter((x): x is string => typeof x === 'string')
  if (typeof v === 'string') {
    try { const p = JSON.parse(v); return Array.isArray(p) ? p.filter((x): x is string => typeof x === 'string') : [] } catch { return [] }
  }
  return []
}

export function groupesDe(ev: Pick<EvenementPourAcces, 'group_id' | 'group_ids'>): string[] {
  const groupes = enTableau(ev.group_ids)
  return groupes.length ? groupes : (ev.group_id ? [ev.group_id] : [])
}

/** Ce qui se décide sans requête : organisateur, invitation nommée ou par email. */
export function accesDirect(ev: EvenementPourAcces, visiteur: Visiteur): boolean {
  if (ev.created_by === visiteur.id) return true
  if (ev.invited_member_ids?.includes(visiteur.id)) return true
  const email = visiteur.email?.trim().toLowerCase()
  return !!email && enTableau(ev.extra_emails).some(e => e.trim().toLowerCase() === email)
}

/**
 * La règle complète, pour un événement déjà lu (colonnes COLONNES_ACCES).
 * Lève une erreur si la base ne répond pas : mieux vaut un échec visible
 * qu'un « introuvable » trompeur pour un participant légitime.
 */
export async function aAcces(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  admin: any,
  ev: EvenementPourAcces,
  visiteur: Visiteur,
): Promise<boolean> {
  if (accesDirect(ev, visiteur)) return true

  const groupes = groupesDe(ev)
  if (groupes.length > 0) {
    const { data: membre, error: e1 } = await admin
      .from('group_members').select('group_id')
      .eq('user_id', visiteur.id).in('group_id', groupes).in('status', ['active', 'invited'])
      .limit(1)
    if (e1) throw new Error(e1.message)
    if (membre?.length) return true

    const { data: proprietaire, error: e2 } = await admin
      .from('groups').select('id')
      .eq('owner_id', visiteur.id).in('id', groupes)
      .limit(1)
    if (e2) throw new Error(e2.message)
    if (proprietaire?.length) return true
  }

  const { data: reponses, error: e3 } = await admin
    .from('availabilities').select('id')
    .eq('event_id', ev.id).eq('user_id', visiteur.id)
    .limit(1)
  if (e3) throw new Error(e3.message)
  return !!reponses?.length
}

/** Lit l'événement et applique la règle. Événement inexistant : false. */
export async function peutAccederEvenement(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  admin: any,
  evenementId: string,
  visiteur: Visiteur,
): Promise<boolean> {
  const { data: ev, error } = await admin.from('events').select(COLONNES_ACCES).eq('id', evenementId).maybeSingle()
  if (error) throw new Error(error.message)
  if (!ev) return false
  return aAcces(admin, ev as EvenementPourAcces, visiteur)
}

/**
 * À placer juste après le contrôle de connexion d'une route :
 *   const refus = await refusAcces(adminSupabase, id, user)
 *   if (refus) return refus
 */
export async function refusAcces(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  admin: any,
  evenementId: string,
  visiteur: Visiteur,
): Promise<NextResponse | null> {
  try {
    if (await peutAccederEvenement(admin, evenementId, visiteur)) return null
    return NextResponse.json({ error: 'Événement introuvable' }, { status: 404 })
  } catch (e) {
    console.error('Contrôle d\u2019accès à l\u2019événement impossible :', e)
    return NextResponse.json({ error: 'Vérification de l\u2019accès impossible. Réessayez.' }, { status: 500 })
  }
}
