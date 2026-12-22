// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { EtatParcours } from '@/lib/question-engine/stockage'
import { Carte } from './Ecran'

/**
 * Invitation au premier lancement tant que le profil n'a jamais été validé :
 * sans lui, le moteur ignore la personne dans les calculs de la phase
 * Activités. Avec `affiner` (page Profil), une fois le profil fait, la carte
 * propose de rejouer pour l'affiner. Rien ne s'affiche avant la réponse du
 * serveur, ni en cas d'erreur : la carte n'est qu'une suggestion.
 */

type Situation = { incomplet: boolean; enCours: EtatParcours | null }

const lien: React.CSSProperties = {
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  minHeight: 46, borderRadius: 'var(--app-radius-sm)', textDecoration: 'none',
  fontSize: 'var(--app-text-sm)', fontWeight: 700,
}

export default function InvitationProfil({ affiner = false, retour }: {
  affiner?: boolean
  /** Page où revenir après le premier lancement ; par défaut, la page courante. */
  retour?: string
}) {
  const chemin = usePathname()
  const [situation, setSituation] = useState<Situation | null>(null)

  useEffect(() => {
    let actif = true
    fetch('/api/question-engine', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(json => {
        if (actif && json) setSituation({ incomplet: json.profilIncomplet === true, enCours: json.etat ?? null })
      })
      .catch(() => { /* simple suggestion : rien à afficher */ })
    return () => { actif = false }
  }, [])

  if (!situation) return null
  const { incomplet, enCours } = situation
  const reponses = enCours?.repondues ?? 0

  if (incomplet) {
    const cible = `/app/bienvenue?retour=${encodeURIComponent(retour ?? chemin)}`
    return (
      <Carte style={{
        background: 'linear-gradient(145deg, rgba(124,58,237,0.18), rgba(236,72,153,0.08))',
        borderColor: 'var(--app-border-strong)',
      }}>
        <div style={{ display: 'flex', gap: 'var(--app-space-3)', alignItems: 'flex-start', marginBottom: 'var(--app-space-4)' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 style={{ fontSize: 'var(--app-text-lg)', fontWeight: 800, margin: '0 0 6px', color: 'var(--app-text)' }}>
              Ton profil reste à créer
            </h2>
            <p style={{ fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)', lineHeight: 1.55, margin: 0 }}>
              Sans lui, IRIS ne peut pas tenir compte de tes goûts dans les propositions du groupe.
              Quelques questions pratiques, puis un jeu de cartes : environ 4 minutes.
            </p>
          </div>
          {/* Iris, qui mène le premier lancement. */}
          {/* eslint-disable-next-line @next/next/no-img-element -- image déjà dimensionnée et compressée */}
          <img src="/mascotte/accueil.webp" alt="" width={495} height={720} style={{ flexShrink: 0, height: 92, width: 'auto' }} />
        </div>
        <Link href={cible} style={{ ...lien, background: 'var(--app-grad)', color: 'var(--app-on-primary)' }}>
          {reponses > 0 ? `Reprendre (${reponses} réponse${reponses > 1 ? 's' : ''})` : 'Créer mon profil'}
        </Link>
      </Carte>
    )
  }

  if (!affiner) return null
  return (
    <Carte>
      <h2 style={{ fontSize: 'var(--app-text-base)', fontWeight: 800, margin: '0 0 6px', color: 'var(--app-text)' }}>
        Affiner mes préférences
      </h2>
      <p style={{ fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)', lineHeight: 1.55, margin: '0 0 var(--app-space-4)' }}>
        Un jeu de cartes de quelques minutes pour ajuster tes goûts et l&apos;importance
        de chaque critère. Tu choisis ensuite ce que tu gardes.
      </p>
      <Link href="/app/profil/affiner" style={{ ...lien, border: '1.5px solid var(--app-border-strong)', color: 'var(--app-primary)' }}>
        {reponses > 0 ? `Reprendre ma partie (${reponses} réponse${reponses > 1 ? 's' : ''})` : 'Jouer'}
      </Link>
    </Carte>
  )
}
