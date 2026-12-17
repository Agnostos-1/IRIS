// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import type { createAdminClient } from '@/lib/supabase/admin'

type ClientAdmin = ReturnType<typeof createAdminClient>

/**
 * Chemin du lien d'invitation à un événement.
 *
 * Il vit sous /app, dans la portée du manifeste : une application installée
 * sur Android réclame les liens de sa portée, et le lien s'ouvre alors
 * directement dans l'application plutôt que dans le navigateur. L'ancien
 * chemin /join/<code> restait hors de portée et finissait toujours dans un
 * onglet. Sur ordinateur, ce chemin renvoie vers /join, donc vers le site.
 */
export function cheminInvitation(code: string): string {
  return `/app/rejoindre/${code}`
}

/**
 * Fait rejoindre un événement par son lien d'invitation.
 *
 * Partagé entre /join (le site) et /app/rejoindre (l'application) : la règle
 * est délicate, et deux copies finiraient par diverger.
 *
 * Rejoindre par CE lien (celui de l'événement, pas d'un groupe) ne doit jamais
 * faire adhérer à un groupe. C'est précisément ce que le mécanisme « extra »
 * existe pour couvrir : la personne devient un participant individuel de CET
 * événement, et c'est ensuite à l'organisateur de décider — à la clôture des
 * disponibilités — de la rattacher ou non à un groupe existant ou nouveau.
 */
export async function rejoindreParLienEvenement(
  admin: ClientAdmin,
  evenement: { id: string; group_id: string | null; group_ids: string[] | null },
  utilisateur: { id: string; email?: string | null },
): Promise<void> {
  const { data: evFull } = await admin
    .from('events')
    .select('extra_emails')
    .eq('id', evenement.id)
    .single()

  const extras: string[] = evFull?.extra_emails ?? []
  if (utilisateur.email && !extras.includes(utilisateur.email)) {
    await admin
      .from('events')
      .update({ extra_emails: [...extras, utilisateur.email] })
      .eq('id', evenement.id)
  }

  // Si cette personne a déjà une invitation de groupe en attente pour un groupe
  // lié à cet événement (ex. ajoutée par l'organisateur mais jamais passée par
  // le lien de groupe), on la finalise ici — on ne crée jamais de nouvelle
  // adhésion par ce lien (cf. ci-dessus), on complète seulement une invitation
  // déjà existante.
  const groupesEvenement: string[] = evenement.group_ids?.length
    ? evenement.group_ids
    : (evenement.group_id ? [evenement.group_id] : [])
  if (groupesEvenement.length > 0) {
    await admin
      .from('group_members')
      .update({ status: 'active', joined_at: new Date().toISOString() })
      .eq('user_id', utilisateur.id)
      .in('group_id', groupesEvenement)
      .eq('status', 'invited')
  }
}
