// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

// Envoi des notifications de l'appli (Web Push). Côté serveur seulement.
//
// Le message est chiffré pour l'appareil : le service du navigateur (Google,
// Apple, Mozilla, Microsoft) le transporte sans pouvoir le lire. Un envoi qui
// échoue ne doit jamais faire échouer l'action qui l'a déclenché.

import { generateRequestDetails } from 'web-push'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { MessageNotification, TypeNotification } from './types'

/** Au-delà, une notification d'étape n'a plus d'intérêt : elle est abandonnée. */
const DUREE_DE_VIE_S = 3 * 24 * 3600
const DELAI_ENVOI_MS = 10_000

export type Abonnement = { endpoint: string; p256dh: string; auth: string }

export const clePublique = (): string | null =>
  process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY ? process.env.VAPID_PUBLIC_KEY : null

/**
 * Services d'envoi des navigateurs. L'adresse vient du téléphone et c'est notre
 * serveur qui l'appelle : sans cette liste, on pourrait lui faire appeler
 * n'importe quelle adresse, y compris interne.
 */
const SERVICES = [
  'fcm.googleapis.com', 'android.googleapis.com', 'push.services.mozilla.com',
  'push.apple.com', 'notify.windows.com',
]

export function adresseEnvoiValide(endpoint: unknown): endpoint is string {
  if (typeof endpoint !== 'string' || endpoint.length > 2000) return false
  let url: URL
  try { url = new URL(endpoint) } catch { return false }
  if (process.env.NODE_ENV === 'development' && url.hostname === 'localhost') return true
  return url.protocol === 'https:' && url.port === '' && !url.username
    && SERVICES.some(s => url.hostname === s || url.hostname.endsWith(`.${s}`))
}

async function envoyerUn(
  admin: SupabaseClient, abonnement: Abonnement, message: MessageNotification,
): Promise<boolean> {
  try {
    const requete = generateRequestDetails(
      { endpoint: abonnement.endpoint, keys: { p256dh: abonnement.p256dh, auth: abonnement.auth } },
      JSON.stringify(message),
      {
        vapidDetails: {
          // Contact demandé par la norme : l'adresse du site suffit.
          subject: 'https://iris-website.com',
          publicKey: process.env.VAPID_PUBLIC_KEY!,
          privateKey: process.env.VAPID_PRIVATE_KEY!,
        },
        TTL: DUREE_DE_VIE_S,
        urgency: 'high',
      },
    )
    const entetes = new Headers(requete.headers as Record<string, string>)
    entetes.delete('Content-Length') // recalculé par fetch
    const reponse = await fetch(requete.endpoint, {
      method: 'POST',
      headers: entetes,
      body: new Uint8Array(requete.body),
      redirect: 'error',
      signal: AbortSignal.timeout(DELAI_ENVOI_MS),
    })
    if (reponse.ok) return true
    // Appli désinstallée ou autorisation retirée : l'abonnement est mort.
    if (reponse.status === 404 || reponse.status === 410) {
      await admin.from('push_abonnements').delete().eq('endpoint', abonnement.endpoint)
    } else {
      console.error('Notification refusée :', reponse.status, new URL(abonnement.endpoint).hostname)
    }
  } catch (e) {
    console.error('Notification non envoyée :', e instanceof Error ? e.message : e)
  }
  return false
}

const abreger = (texte: string, max: number) => texte.length > max ? `${texte.slice(0, max - 1).trimEnd()}…` : texte

/** Renvoie les abonnements joints. */
export async function envoyerAuxAppareils<A extends Abonnement>(
  admin: SupabaseClient, abonnements: A[], message: MessageNotification,
): Promise<A[]> {
  if (!clePublique()) return []
  // Les noms sont saisis librement, et un message trop long serait refusé.
  const court = { ...message, titre: abreger(message.titre, 80), corps: abreger(message.corps, 240) }
  const envois = await Promise.all(abonnements.map(a => envoyerUn(admin, a, court)))
  return abonnements.filter((_, i) => envois[i])
}

/** Prévient ces personnes, sauf celles qui ont désactivé ce type. Renvoie celles dont un appareil a été joint. */
export async function notifier(
  admin: SupabaseClient, userIds: string[], type: TypeNotification, message: MessageNotification,
): Promise<Set<string>> {
  if (!clePublique() || userIds.length === 0) return new Set()
  const [{ data: abonnements, error: e1 }, { data: reglages, error: e2 }] = await Promise.all([
    admin.from('push_abonnements').select('user_id, endpoint, p256dh, auth').in('user_id', userIds),
    admin.from('notifications_reglages').select('user_id, desactivees').in('user_id', userIds),
  ])
  // Sans les réglages, on ignore qui a dit non : mieux vaut ne prévenir personne.
  if (e1 || e2) {
    console.error('Notifications : lecture impossible :', (e1 ?? e2)!.message)
    return new Set()
  }
  const refus = new Set((reglages ?? []).filter(r => (r.desactivees ?? []).includes(type)).map(r => r.user_id))
  const joints = await envoyerAuxAppareils(admin, (abonnements ?? []).filter(a => !refus.has(a.user_id)), message)
  return new Set(joints.map(a => a.user_id))
}
