// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import type { createAdminClient } from '@/lib/supabase/admin'
import { enTableau } from '@/lib/iris/acces-evenement'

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
 * Lien d'invitation à un groupe, sous /app pour la même raison. Sur
 * ordinateur, il renvoie vers /join/group/<code>, la page du site.
 */
export function cheminInvitationGroupe(code: string): string {
  return `/app/groupes/rejoindre/${code}`
}

const ESSAIS_MAX = 25

/**
 * Ajoute une adresse à extra_emails sans en effacer une autre.
 *
 * Lire la liste puis la réécrire en entier perdait des adresses quand
 * plusieurs personnes rejoignaient au même moment (un QR code montré en
 * réunion) : chaque écriture repartait de la liste lue, sans les ajouts faits
 * entre-temps. Depuis le contrôle d'accès (lib/iris/acces-evenement.ts), une
 * personne effacée de la liste recevait « Événement introuvable ».
 *
 * L'écriture ne passe donc que si la liste n'a pas changé depuis la lecture ;
 * sinon, on relit et on recommence. Pas de fonction SQL à créer : la condition
 * porte sur la liste entière, comparée par la base (colonne jsonb).
 *
 * Renvoie 'deja' si l'adresse y figure (casse ignorée, comme pour l'accès).
 * Lève une erreur si la base ne répond pas ou reste trop disputée.
 */
export async function ajouterExtraEmail(
  admin: ClientAdmin,
  evenementId: string,
  email: string,
): Promise<'ajoute' | 'deja'> {
  const cible = email.trim().toLowerCase()
  for (let essai = 0; essai < ESSAIS_MAX; essai++) {
    const { data, error } = await admin
      .from('events').select('extra_emails').eq('id', evenementId).maybeSingle()
    if (error) throw new Error(error.message)
    if (!data) throw new Error('Événement introuvable')

    const lu: unknown = data.extra_emails ?? null
    const liste = enTableau(lu)
    if (liste.some(e => e.trim().toLowerCase() === cible)) return 'deja'

    const maj = admin.from('events').update({ extra_emails: [...liste, email.trim()] }).eq('id', evenementId)
    const { data: ecrit, error: e2 } = await (lu === null
      ? maj.is('extra_emails', null)
      : maj.eq('extra_emails', JSON.stringify(lu))
    ).select('id')
    if (e2) throw new Error(e2.message)
    if (ecrit?.length) return 'ajoute'

    // Quelqu'un a écrit entre la lecture et l'écriture : on attend un délai
    // tiré au hasard, dont le plafond double à chaque essai (jusqu'à 1 s),
    // pour que les personnes en concurrence ne se gênent plus.
    await new Promise(r => setTimeout(r, Math.random() * Math.min(1000, 50 * 2 ** essai)))
  }
  throw new Error('Trop de personnes rejoignent en même temps : réessaie dans un instant.')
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
  // C'est cette adresse qui donne accès à l'événement : un échec doit se voir
  // ici plutôt que finir en « introuvable » sur la page de l'événement.
  if (utilisateur.email) await ajouterExtraEmail(admin, evenement.id, utilisateur.email)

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
