// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

'use client'

import Link from 'next/link'
import Ecran, { Carte } from '../_components/Ecran'
import { CarteCompte, CarteEffacement, CarteMotDePasse } from '../_components/Compte'
import { CarteNotifications } from '../_components/Notifications'
import { useInstallation } from '../_lib/installation'
import { choisirTheme, useTheme, type Theme } from '../_lib/theme'

export default function PlusApp() {
  // Lu sur l'appli elle-même, pas dans un état de la page : la page partait
  // toujours de « Sombre », et un appui sur « Sombre » après un passage en
  // clair ne changeait plus rien.
  const theme = useTheme()
  const { etat } = useInstallation()

  return (
    <Ecran titre="Plus" sousTitre="Réglages et informations">
      <CarteCompte />
      <CarteNotifications />
      <CarteMotDePasse />
      {(etat === 'proposable' || etat === 'manuelle') && (
        <Link href="/app/installer" style={{ display: 'block', textDecoration: 'none', marginBottom: 'var(--app-space-3)' }}>
          <Carte>
            <div style={{ fontSize: 'var(--app-text-base)', fontWeight: 700, color: 'var(--app-text)', marginBottom: 4 }}>
              Installer l&apos;appli
            </div>
            <p style={{ fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)', margin: 0, lineHeight: 1.5 }}>
              Pour ouvrir IRIS depuis ton écran d&apos;accueil.
            </p>
          </Carte>
        </Link>
      )}
      <Carte style={{ marginBottom: 'var(--app-space-3)' }}>
        <div style={{
          fontSize: 'var(--app-text-base)', fontWeight: 700,
          color: 'var(--app-text)', marginBottom: 'var(--app-space-2)',
        }}>
          Apparence
        </div>
        <p style={{
          fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)',
          margin: '0 0 var(--app-space-4)', lineHeight: 1.5,
        }}>
          L&apos;application est sombre par défaut. Ton choix est gardé sur ce téléphone.
        </p>

        <div style={{ display: 'flex', gap: 'var(--app-space-2)' }}>
          {(['dark', 'light'] as Theme[]).map(t => {
            const actif = theme === t
            return (
              <button key={t} type="button" aria-pressed={actif} onClick={() => choisirTheme(t)} style={{
                flex: 1, minWidth: 0,
                borderRadius: 'var(--app-radius-sm)',
                border: `1.5px solid ${actif ? 'var(--app-primary)' : 'var(--app-border-strong)'}`,
                background: actif ? 'var(--app-primary)' : 'transparent',
                color: actif ? 'var(--app-on-primary)' : 'var(--app-text-muted)',
                fontSize: 'var(--app-text-sm)', fontWeight: 700,
                cursor: 'pointer',
              }}>
                {t === 'dark' ? 'Sombre' : 'Clair'}
              </button>
            )
          })}
        </div>
      </Carte>

      <CarteEffacement />
    </Ecran>
  )
}
