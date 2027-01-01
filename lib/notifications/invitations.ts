// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

// Invitations à un événement ou à un groupe : email à chaque adresse, avec le
// lien, et notification à celles qui ont un compte. Côté serveur seulement.

import { after } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { sendEventInviteEmail, sendGroupInviteEmail } from '@/lib/email/send'
import { cheminInvitation, cheminInvitationGroupe } from '@/lib/invitation'
import { formaterJour } from '@/lib/iris/quorum'
import { notifier } from './envoi'

/** `id` absent : pas encore de compte. */
type Invite = { id?: string; email: string }

async function nomDe(admin: SupabaseClient, userId: string): Promise<string> {
  const { data } = await admin.from('users').select('display_name, email').eq('id', userId).single()
  return data?.display_name ?? data?.email?.split('@')[0] ?? 'Un membre IRIS'
}

const lien = (chemin: string) => `${process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'}${chemin}`

/**
 * Après la réponse, mais attendu : lancés sans attendre, les envois pouvaient
 * se perdre, Vercel gelant la fonction dès la réponse rendue.
 */
function apresReponse(envoi: () => Promise<void>) {
  after(async () => {
    try { await envoi() } catch (e) { console.error('Invitation non envoyée :', e) }
  })
}

const comptes = (invites: Invite[], auteurId: string) =>
  invites.flatMap(i => i.id && i.id !== auteurId ? [i.id] : [])

export function inviterAEvenement(
  admin: SupabaseClient,
  evenement: { id: string; name: string; invite_code: string; deadline?: string | null },
  auteurId: string,
  invites: Invite[],
): void {
  if (invites.length === 0) return
  apresReponse(async () => {
    const inviterName = await nomDe(admin, auteurId)
    const delai = evenement.deadline ? `, d’ici le ${formaterJour(evenement.deadline)}` : ''
    await notifier(admin, comptes(invites, auteurId), 'invitations', {
      titre: evenement.name,
      corps: `${inviterName} t’invite. Indique tes disponibilités${delai}.`,
      url: `/app/evenements/${evenement.id}`,
      etiquette: `evenement-${evenement.id}`,
    })
    for (const i of invites) {
      await sendEventInviteEmail({
        to: i.email, inviterName, eventName: evenement.name,
        joinUrl: lien(cheminInvitation(evenement.invite_code)), isExistingUser: Boolean(i.id),
      })
    }
  })
}

export function inviterAuGroupe(
  admin: SupabaseClient,
  groupe: { id: string; name: string; invite_code: string },
  auteurId: string,
  invites: Invite[],
): void {
  if (invites.length === 0) return
  apresReponse(async () => {
    const inviterName = await nomDe(admin, auteurId)
    await notifier(admin, comptes(invites, auteurId), 'invitations', {
      titre: groupe.name,
      corps: `${inviterName} t’invite à rejoindre ce groupe.`,
      url: `/app/groupes/${groupe.id}`,
      etiquette: `groupe-${groupe.id}`,
    })
    for (const i of invites) {
      await sendGroupInviteEmail({
        to: i.email, inviterName, groupName: groupe.name,
        joinUrl: lien(cheminInvitationGroupe(groupe.invite_code)), isExistingUser: Boolean(i.id),
      })
    }
  })
}
