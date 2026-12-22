// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

'use client'

import { useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { Carte } from './Ecran'
import { carteMasquee, masquerCarte, useInstallation } from '../_lib/installation'

/**
 * Proposition d'installer l'appli, sur l'accueil et la page d'un événement,
 * quand l'appli tourne dans le navigateur d'un téléphone : c'est le cas de
 * quelqu'un qui arrive par un lien d'invitation. Elle ne bloque rien et se
 * range pour deux semaines avec « Plus tard ». Quand le navigateur sait
 * installer d'un geste, le bouton ouvre directement sa fenêtre ; sinon, il
 * mène à la page d'installation, qui montre le geste à faire.
 */

const aucunAbonnement = () => () => {}

export default function InvitationInstallation() {
  const { etat, appareil, installer } = useInstallation()
  // Côté serveur, la carte est tenue pour masquée : rien ne s'affiche avant de connaître le navigateur.
  const masqueeAvant = useSyncExternalStore(aucunAbonnement, carteMasquee, () => true)
  const [masquee, setMasquee] = useState(false)

  if (masquee || masqueeAvant) return null
  if (appareil !== 'android' && appareil !== 'iphone') return null
  if (etat !== 'proposable' && etat !== 'manuelle') return null

  const plusTard = () => { masquerCarte(); setMasquee(true) }
  const lien: React.CSSProperties = {
    flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 44,
    borderRadius: 'var(--app-radius-sm)', textDecoration: 'none', cursor: 'pointer',
    fontSize: 'var(--app-text-sm)', fontWeight: 700,
  }
  const principal: React.CSSProperties = { ...lien, border: 'none', background: 'var(--app-grad)', color: 'var(--app-on-primary)' }

  return (
    <Carte>
      <div style={{ display: 'flex', gap: 'var(--app-space-3)', alignItems: 'center', marginBottom: 'var(--app-space-4)' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2 style={{ fontSize: 'var(--app-text-base)', fontWeight: 800, margin: '0 0 6px', color: 'var(--app-text)' }}>
            Installe IRIS sur ton téléphone
          </h2>
          <p style={{ fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)', lineHeight: 1.55, margin: 0 }}>
            Tu la retrouveras sur ton écran d&apos;accueil, comme une appli, sans repasser par ce lien.
          </p>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element -- image déjà dimensionnée et compressée */}
        <img src="/mascotte/telephone.webp" alt="" width={472} height={720} style={{ flexShrink: 0, height: 84, width: 'auto' }} />
      </div>
      <div style={{ display: 'flex', gap: 'var(--app-space-2)' }}>
        <button type="button" onClick={plusTard}
          style={{ ...lien, background: 'transparent', border: '1.5px solid var(--app-border-strong)', color: 'var(--app-text-muted)' }}>
          Plus tard
        </button>
        {etat === 'proposable'
          ? <button type="button" style={principal} onClick={() => void installer()}>Installer</button>
          : <Link href="/app/installer" style={principal}>Installer</Link>}
      </div>
    </Carte>
  )
}
