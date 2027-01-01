// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import { useCallback, useSyncExternalStore } from 'react'
import { estMobile } from '@/lib/appareil'

/**
 * Installation de l'appli sur l'écran d'accueil.
 *
 * Chrome, Edge et Samsung Internet sur Android annoncent qu'ils peuvent
 * installer l'appli par l'événement `beforeinstallprompt`, une seule fois par
 * chargement de page et souvent dès le début. On le garde de côté (ce qui
 * retire aussi la petite bannière de Chrome) pour l'ouvrir au moment où la
 * personne touche « Installer » : la page /app/installer, ou la carte
 * proposée dans l'appli. Firefox, Safari et les navigateurs d'iPhone ne
 * l'annoncent pas : on y explique le geste à faire dans leur menu.
 *
 * L'écoute commence dès le chargement de ce module (importé par le
 * gabarit de l'appli), avant l'affichage, pour ne pas manquer l'événement.
 */

interface PropositionInstallation extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let proposition: PropositionInstallation | null = null
let installeeIci = false
const abonnes = new Set<() => void>()
const prevenir = () => abonnes.forEach(f => f())

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault()
    proposition = e as PropositionInstallation
    prevenir()
  })
  window.addEventListener('appinstalled', () => {
    proposition = null
    installeeIci = true
    prevenir()
  })
}

/**
 * - `dans_appli` : la page est ouverte dans l'appli installée ;
 * - `installee` : installée à l'instant, depuis cette page ;
 * - `proposable` : le navigateur peut installer d'un geste ;
 * - `manuelle` : il faut passer par le menu du navigateur (ou l'appli est
 *   déjà installée : le navigateur ne la propose plus) ;
 * - `inconnu` : rendu serveur, avant de connaître le navigateur.
 */
export type EtatInstallation = 'dans_appli' | 'installee' | 'proposable' | 'manuelle' | 'inconnu'

export type Appareil = 'android' | 'iphone' | 'ordinateur'

export function dansAppli(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true
}

function lireEtat(): EtatInstallation {
  if (dansAppli()) return 'dans_appli'
  if (installeeIci) return 'installee'
  return proposition ? 'proposable' : 'manuelle'
}

/** Appareil d'après le navigateur ; un iPad récent se dit Mac et passe pour un ordinateur. */
export function appareilDe(userAgent: string): Appareil {
  if (/iphone|ipad|ipod/i.test(userAgent)) return 'iphone'
  return estMobile(userAgent) ? 'android' : 'ordinateur'
}

function abonner(f: () => void) {
  abonnes.add(f)
  const media = window.matchMedia('(display-mode: standalone)')
  media.addEventListener('change', f)
  return () => { abonnes.delete(f); media.removeEventListener('change', f) }
}

const appareilClient = () => appareilDe(navigator.userAgent)
const appareilServeur = () => null

export function useInstallation() {
  const etat = useSyncExternalStore(abonner, lireEtat, () => 'inconnu' as const)
  const appareil = useSyncExternalStore(abonner, appareilClient, appareilServeur)

  /** Ouvre la fenêtre d'installation du navigateur, si elle est disponible. */
  const installer = useCallback(async (): Promise<'acceptee' | 'refusee' | 'indisponible'> => {
    const p = proposition
    if (!p) return 'indisponible'
    // Une proposition ne sert qu'une fois, acceptée ou non.
    proposition = null
    await p.prompt()
    const { outcome } = await p.userChoice
    if (outcome === 'accepted') installeeIci = true
    prevenir()
    return outcome === 'accepted' ? 'acceptee' : 'refusee'
  }, [])

  return { etat, appareil, installer }
}

// ─── Carte d'invitation dans l'appli ─────────────────────────────────────────

const CLE_REFUS = 'iris-installation-plus-tard'
/** Après « Plus tard », la carte revient au bout de ce délai. */
const DELAI_RELANCE = 14 * 24 * 3600 * 1000

export function carteMasquee(): boolean {
  try {
    const le = Number(localStorage.getItem(CLE_REFUS))
    return Number.isFinite(le) && Date.now() - le < DELAI_RELANCE
  } catch { return false }
}

export function masquerCarte(): void {
  try { localStorage.setItem(CLE_REFUS, String(Date.now())) } catch { /* stockage indisponible : la carte reviendra */ }
}
