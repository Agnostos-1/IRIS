// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

// Notifications de l'appli : autorisation du navigateur, abonnement de cet
// appareil et réglages du compte.

import { useCallback, useEffect, useState } from 'react'
import type { TypeNotification } from '@/lib/notifications/types'
import { appareilDe, dansAppli } from './installation'

const ROUTE = '/api/notifications'

/**
 * - `indisponible` : le serveur n'a pas de clé, ou ne répond pas : ne rien montrer ;
 * - `a_installer` : iPhone hors de l'appli installée, seule à y avoir droit ;
 * - `bloquee` : refusées dans le navigateur, qui ne redemandera pas ;
 */
export type EtatNotifications =
  | 'chargement' | 'indisponible' | 'non_prise_en_charge' | 'a_installer' | 'bloquee' | 'inactive' | 'active'

const priseEnCharge = () =>
  'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

async function appeler(methode: string, corps?: unknown, chemin = ROUTE) {
  const reponse = await fetch(chemin, {
    method: methode,
    cache: 'no-store',
    ...(corps ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) } : {}),
  })
  const donnees = await reponse.json().catch(() => ({}))
  if (!reponse.ok) throw new Error(donnees.error ?? `Le serveur a répondu ${reponse.status}.`)
  return donnees
}

/** Abonnement de cet appareil, s'il y en a un. N'attend pas le service worker. */
export async function abonnementActuel(): Promise<PushSubscription | null> {
  if (!priseEnCharge()) return null
  const enregistrement = await navigator.serviceWorker.getRegistration('/app')
  return await enregistrement?.pushManager.getSubscription() ?? null
}

/**
 * Au lancement : rattache cet appareil au compte connecté. Sans cela, après
 * une session expirée puis une connexion avec un autre compte, l'appareil
 * recevrait encore les notifications du premier.
 */
export async function resynchroniserAbonnement(): Promise<void> {
  const abonnement = await abonnementActuel()
  if (abonnement) await appeler('POST', abonnement.toJSON())
}

/** Côté serveur seulement ; à faire avant la déconnexion, qui retire le droit de le demander. */
export async function oublierAppareil(abonnement: PushSubscription): Promise<void> {
  await appeler('DELETE', { endpoint: abonnement.endpoint })
}

/** Le service worker peut être encore en cours d'installation au premier lancement. */
async function serviceWorkerPret(): Promise<ServiceWorkerRegistration> {
  await navigator.serviceWorker.register('/app/sw.js', { scope: '/app' })
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, non) => setTimeout(() => non(new Error('L’appli n’est pas prête. Réessaie.')), 10_000)),
  ])
}

export function useNotifications() {
  const [etat, setEtat] = useState<EtatNotifications>('chargement')
  const [cle, setCle] = useState<string | null>(null)
  const [desactivees, setDesactivees] = useState<TypeNotification[]>([])

  useEffect(() => {
    let actif = true
    async function lire() {
      const reglages = await appeler('GET')
      if (!actif) return
      setCle(reglages.clePublique)
      setDesactivees(reglages.desactivees)
      if (!reglages.clePublique) return setEtat('indisponible')
      if (!priseEnCharge()) {
        return setEtat(appareilDe(navigator.userAgent) === 'iphone' && !dansAppli() ? 'a_installer' : 'non_prise_en_charge')
      }
      if (Notification.permission === 'denied') return setEtat('bloquee')
      const abonnement = Notification.permission === 'granted' ? await abonnementActuel() : null
      if (actif) setEtat(abonnement ? 'active' : 'inactive')
    }
    lire().catch(() => { if (actif) setEtat('indisponible') })
    return () => { actif = false }
  }, [])

  /** À appeler depuis un appui : le navigateur n'ouvre sa demande qu'à ce moment-là. */
  const activer = useCallback(async () => {
    const permission = await Notification.requestPermission()
    if (permission === 'denied') return setEtat('bloquee')
    // Demande fermée sans réponse : on pourra la refaire.
    if (permission !== 'granted') return
    const enregistrement = await serviceWorkerPret()
    // Un abonnement resté d'une ancienne clé du serveur ne recevrait rien.
    await (await enregistrement.pushManager.getSubscription())?.unsubscribe()
    const abonnement = await enregistrement.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cle! })
    try {
      await appeler('POST', abonnement.toJSON())
    } catch (e) {
      await abonnement.unsubscribe().catch(() => {})
      throw e
    }
    setEtat('active')
  }, [cle])

  const desactiver = useCallback(async () => {
    const abonnement = await abonnementActuel()
    if (abonnement) {
      // Même si le serveur ne répond pas, l'appareil ne recevra plus rien, et
      // le serveur l'oubliera au premier envoi refusé.
      await oublierAppareil(abonnement).catch(() => {})
      await abonnement.unsubscribe()
    }
    setEtat('inactive')
  }, [])

  const regler = useCallback(async (type: TypeNotification, actif: boolean) => {
    const avant = desactivees
    const apres = actif ? avant.filter(t => t !== type) : [...avant, type]
    setDesactivees(apres)
    try {
      await appeler('PUT', { desactivees: apres })
    } catch (e) {
      setDesactivees(avant)
      throw e
    }
  }, [desactivees])

  const essayer = useCallback(async () => {
    const abonnement = await abonnementActuel()
    if (!abonnement) return setEtat('inactive')
    await appeler('POST', { endpoint: abonnement.endpoint }, `${ROUTE}/test`)
  }, [])

  return { etat, desactivees, activer, desactiver, regler, essayer }
}

// ─── Carte d'invitation sur la page d'un événement ───────────────────────────

const CLE_REFUS = 'iris-notifications-plus-tard'
const DELAI_RELANCE = 14 * 24 * 3600 * 1000

export function carteNotificationsMasquee(): boolean {
  try {
    const le = Number(localStorage.getItem(CLE_REFUS))
    return Number.isFinite(le) && Date.now() - le < DELAI_RELANCE
  } catch { return false }
}

export function masquerCarteNotifications(): void {
  try { localStorage.setItem(CLE_REFUS, String(Date.now())) } catch { /* stockage indisponible : la carte reviendra */ }
}
