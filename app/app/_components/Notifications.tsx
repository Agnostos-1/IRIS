// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

'use client'

import Link from 'next/link'
import { useState, useSyncExternalStore } from 'react'
import { TYPES_NOTIFICATION } from '@/lib/notifications/types'
import { carteMasquee, useInstallation } from '../_lib/installation'
import { carteNotificationsMasquee, masquerCarteNotifications, useNotifications } from '../_lib/notifications'
import { Carte } from './Ecran'
import Interrupteur from './Interrupteur'

type Action = { nom: 'repos' } | { nom: 'encours' } | { nom: 'fait'; message: string } | { nom: 'echec'; message: string }

/** Lance une action en gardant son état et son éventuelle erreur. */
function useAction() {
  const [action, setAction] = useState<Action>({ nom: 'repos' })
  async function lancer(f: () => Promise<void>, succes?: string) {
    setAction({ nom: 'encours' })
    try {
      await f()
      setAction(succes ? { nom: 'fait', message: succes } : { nom: 'repos' })
    } catch (e) {
      setAction({ nom: 'echec', message: e instanceof Error && e.message ? e.message : 'Une erreur est survenue.' })
    }
  }
  return { action, encours: action.nom === 'encours', lancer }
}

/** Réglages des notifications, dans l'onglet Plus. */
export function CarteNotifications() {
  const { etat, desactivees, activer, desactiver, regler, essayer } = useNotifications()
  const { action, encours, lancer } = useAction()

  if (etat === 'chargement' || etat === 'indisponible') return null

  return (
    <Carte style={{ marginBottom: 'var(--app-space-3)' }}>
      <div style={titre}>Notifications</div>

      {etat === 'non_prise_en_charge' && <p style={texte}>Ce navigateur ne permet pas les notifications.</p>}
      {etat === 'a_installer' && (
        <>
          <p style={texte}>Sur iPhone, elles demandent d’installer l’appli sur ton écran d’accueil.</p>
          <Link href="/app/installer" style={{ ...boutonSecondaire, marginTop: 'var(--app-space-4)' }}>Installer l’appli</Link>
        </>
      )}
      {etat === 'bloquee' && (
        <p style={texte}>
          Elles sont bloquées pour IRIS. Pour les recevoir, autorise-les dans les réglages de ton téléphone
          ou de ton navigateur, puis reviens ici.
        </p>
      )}
      {etat === 'inactive' && (
        <>
          <p style={texte}>Reçois une notification quand on t’invite, quand c’est à toi de jouer et quand un événement avance.</p>
          <button type="button" disabled={encours} onClick={() => lancer(activer)}
            style={{ ...boutonPlein, marginTop: 'var(--app-space-4)' }}>
            {encours ? 'Activation…' : 'Activer les notifications'}
          </button>
        </>
      )}
      {etat === 'active' && (
        <>
          <p style={{ ...texte, marginBottom: 'var(--app-space-4)' }}>
            Actives sur cet appareil. Les choix ci-dessous valent pour tous tes appareils.
          </p>
          <div style={{ display: 'grid', gap: 'var(--app-space-4)', marginBottom: 'var(--app-space-4)' }}>
            {TYPES_NOTIFICATION.map(t => (
              <Interrupteur
                key={t.cle} titre={t.titre} aide={t.aide}
                actif={!desactivees.includes(t.cle)} desactive={encours}
                onChange={v => lancer(() => regler(t.cle, v))}
              />
            ))}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--app-space-2)' }}>
            <button type="button" disabled={encours} style={{ ...boutonSecondaire, flex: '1 1 130px' }}
              onClick={() => lancer(essayer, 'Envoyée : elle arrive dans quelques secondes.')}>
              Faire un essai
            </button>
            <button type="button" disabled={encours} style={{ ...boutonSecondaire, flex: '1 1 130px' }}
              onClick={() => lancer(desactiver)}>
              Désactiver ici
            </button>
          </div>
        </>
      )}
      <Retour action={action} />
    </Carte>
  )
}

const aucunAbonnement = () => () => {}

/**
 * Proposition d'activer les notifications, sur la page d'un événement, une fois
 * qu'on a répondu ou quand on l'organise : c'est là que la suite dépend des
 * autres. Elle laisse d'abord la place à la carte d'installation.
 */
export function InvitationNotifications() {
  const { etat: installation } = useInstallation()
  const placeLibre = useSyncExternalStore(aucunAbonnement, carteMasquee, () => false)
  const masqueeAvant = useSyncExternalStore(aucunAbonnement, carteNotificationsMasquee, () => true)
  const [masquee, setMasquee] = useState(false)
  if (masquee || masqueeAvant || !(installation === 'dans_appli' || placeLibre)) return null
  return <PropositionNotifications onPlusTard={() => { masquerCarteNotifications(); setMasquee(true) }} />
}

function PropositionNotifications({ onPlusTard }: { onPlusTard: () => void }) {
  const { etat, activer } = useNotifications()
  const { action, encours, lancer } = useAction()
  if (etat !== 'inactive') return null
  return (
    <Carte>
      <h2 style={{ fontSize: 'var(--app-text-base)', fontWeight: 800, margin: '0 0 6px', color: 'var(--app-text)' }}>
        Ne rate pas la suite
      </h2>
      <p style={texte}>Reçois une notification quand c’est à toi de jouer, et quand le résultat tombe.</p>
      <div style={{ display: 'flex', gap: 'var(--app-space-2)', marginTop: 'var(--app-space-4)' }}>
        <button type="button" onClick={onPlusTard} disabled={encours} style={{ ...boutonSecondaire, flex: 1 }}>Plus tard</button>
        <button type="button" onClick={() => lancer(activer)} disabled={encours} style={{ ...boutonPlein, flex: 1 }}>
          {encours ? 'Activation…' : 'Activer'}
        </button>
      </div>
      <Retour action={action} />
    </Carte>
  )
}

function Retour({ action }: { action: Action }) {
  if (action.nom !== 'fait' && action.nom !== 'echec') return null
  return (
    <p role="status" style={{
      fontSize: 'var(--app-text-xs)', lineHeight: 1.5, overflowWrap: 'anywhere', margin: 'var(--app-space-3) 0 0',
      color: action.nom === 'echec' ? 'var(--app-danger)' : 'var(--app-text-muted)',
    }}>
      {action.message}
    </p>
  )
}

const titre: React.CSSProperties = {
  fontSize: 'var(--app-text-base)', fontWeight: 700, color: 'var(--app-text)', marginBottom: 'var(--app-space-2)',
}
const texte: React.CSSProperties = {
  fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)', margin: 0, lineHeight: 1.5,
}
const bouton: React.CSSProperties = {
  display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', minWidth: 0, minHeight: 44,
  borderRadius: 'var(--app-radius-sm)', fontSize: 'var(--app-text-sm)', fontWeight: 700, cursor: 'pointer',
  textDecoration: 'none',
}
const boutonPlein: React.CSSProperties = {
  ...bouton, border: 'none', background: 'var(--app-grad)', color: 'var(--app-on-primary)',
}
const boutonSecondaire: React.CSSProperties = {
  ...bouton, border: '1.5px solid var(--app-border-strong)', background: 'transparent', color: 'var(--app-text-muted)',
}
