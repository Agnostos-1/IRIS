// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

// Compte, dans l'appli : déconnexion, mot de passe, effacement du profil.

import { createClient } from '@/lib/supabase/browser'
import type { ImpactEffacement } from '@/lib/effacement-profil'
import { abonnementActuel, oublierAppareil, resynchroniserAbonnement } from './notifications'

export type { ImpactEffacement }

export const MDP_LONGUEUR_MIN = 6

/** Adresse du compte connecté, ou null si la session a disparu. */
export async function lireEmail(): Promise<string | null> {
  const { data } = await createClient().auth.getUser()
  return data.user?.email ?? null
}

/**
 * Déconnecte ce téléphone seulement. Par défaut, Supabase ferme toutes les
 * sessions du compte, sur tous les appareils (c'est ce que fait le site) :
 * se déconnecter de l'appli ne doit pas déconnecter l'ordinateur. Ce téléphone
 * ne reçoit plus non plus les notifications du compte.
 */
export async function seDeconnecter(): Promise<void> {
  const abonnement = await abonnementActuel().catch(() => null)
  if (abonnement) await oublierAppareil(abonnement).catch(() => {})
  const { error } = await createClient().auth.signOut({ scope: 'local' })
  // Sans réseau, Supabase garde la session et renvoie l'erreur : le dire
  // plutôt que d'afficher la connexion à quelqu'un qui est encore connecté.
  if (error) {
    void resynchroniserAbonnement().catch(() => {})
    throw new Error('Déconnexion impossible : vérifie ta connexion internet.')
  }
  await abonnement?.unsubscribe().catch(() => {})
}

export class ErreurMotDePasse extends Error {
  /** Vrai quand Supabase exige de repasser par un lien reçu par email. */
  constructor(message: string, readonly parEmail = false) { super(message) }
}

/** Change le mot de passe, ou en définit un pour qui se connectait par lien. */
export async function changerMotDePasse(motDePasse: string): Promise<void> {
  const { error } = await createClient().auth.updateUser({ password: motDePasse })
  if (!error) return
  const code = (error as { code?: string }).code
  if (code === 'same_password') throw new ErreurMotDePasse('C\u2019est déjà ton mot de passe actuel.')
  if (code === 'weak_password') {
    throw new ErreurMotDePasse('Ce mot de passe est trop simple : choisis-en un plus long ou plus varié.')
  }
  if (code === 'reauthentication_needed') {
    throw new ErreurMotDePasse(
      'Par sécurité, ta connexion est trop ancienne pour changer de mot de passe ici. Passe par « Mot de passe oublié » : tu recevras un lien par email.',
      true,
    )
  }
  if (code === 'session_not_found' || error.status === 401) {
    throw new ErreurMotDePasse('Ta session a expiré. Reconnecte-toi.')
  }
  if (code === 'over_request_rate_limit' || error.status === 429 || /rate limit/i.test(error.message)) {
    throw new ErreurMotDePasse('Trop de demandes d\u2019un coup : attends quelques minutes avant de réessayer.')
  }
  throw new ErreurMotDePasse(`Le changement a échoué (${error.message}).`)
}

/** Groupes et événements à confier à quelqu'un avant d'effacer le profil. */
export async function chargerImpact(): Promise<ImpactEffacement> {
  const reponse = await fetch('/api/profile/deletion-impact', { cache: 'no-store' })
  if (!reponse.ok) {
    throw new Error(reponse.status === 401 ? 'Ta session a expiré. Reconnecte-toi.' : `Le serveur a répondu ${reponse.status}.`)
  }
  const d = await reponse.json()
  return { groups: d.groups ?? [], events: d.events ?? [] }
}

/**
 * Efface le profil (voir /api/profile/delete : le compte, les groupes et
 * l'historique d'équité restent), puis déconnecte ce téléphone.
 */
export async function effacerProfil(
  repreneursGroupes: Record<string, string>,
  repreneursEvenements: Record<string, string>,
): Promise<void> {
  const reponse = await fetch('/api/profile/delete', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      groupTransfers: Object.entries(repreneursGroupes).map(([groupId, newOwnerId]) => ({ groupId, newOwnerId })),
      eventTransfers: Object.entries(repreneursEvenements).map(([eventId, newOrganizerId]) => ({ eventId, newOrganizerId })),
    }),
  })
  if (!reponse.ok) {
    const d = await reponse.json().catch(() => ({}))
    throw new Error(reponse.status === 401 ? 'Ta session a expiré. Reconnecte-toi.' : d.error ?? `L\u2019effacement a échoué (${reponse.status}).`)
  }
  // Le profil est effacé : un échec de la déconnexion ne doit pas le faire
  // croire raté. La session restante mène alors aux premiers pas.
  await seDeconnecter().catch(() => {})
}
