// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import type { StatutRetour } from '@/lib/question-engine/retour'
import { Carte } from './Ecran'

/**
 * Invitation au retour après une sortie (étape 7 du Question Engine), une fois
 * la sortie passée : sur la page de l'événement, et sur l'accueil pour les
 * sorties récentes. Rien ne s'affiche avant la réponse du serveur, ni en cas
 * d'erreur : ce n'est qu'une suggestion.
 */

const lien: React.CSSProperties = {
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  minHeight: 46, borderRadius: 'var(--app-radius-sm)', textDecoration: 'none',
  fontSize: 'var(--app-text-sm)', fontWeight: 700,
  background: 'var(--app-grad)', color: 'var(--app-on-primary)',
}

function CarteRetour({ eventId, nom, statut }: { eventId: string; nom: string | null; statut: 'a_donner' | 'en_cours' }) {
  return (
    <Carte style={{
      background: 'linear-gradient(145deg, rgba(124,58,237,0.18), rgba(236,72,153,0.08))',
      borderColor: 'var(--app-border-strong)',
    }}>
      <div style={{ display: 'flex', gap: 'var(--app-space-3)', alignItems: 'flex-start', marginBottom: 'var(--app-space-4)' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2 style={{ fontSize: 'var(--app-text-lg)', fontWeight: 800, margin: '0 0 6px', color: 'var(--app-text)' }}>
            Comment s&apos;est passée la sortie&nbsp;?
          </h2>
          <p style={{ fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)', lineHeight: 1.55, margin: 0, overflowWrap: 'anywhere' }}>
            {nom ? `Une minute pour dire ce que tu as pensé de «\u00a0${nom}\u00a0».` : 'Une minute pour dire ce que tu en as pensé.'}
            {' '}Ton avis peut ajuster tes goûts, avec ton accord.
          </p>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element -- image déjà dimensionnée et compressée */}
        <img src="/mascotte/accueil.webp" alt="" width={495} height={720} style={{ flexShrink: 0, height: 92, width: 'auto' }} />
      </div>
      <Link href={`/app/evenements/${eventId}/retour`} style={lien}>
        {statut === 'en_cours' ? 'Reprendre mon retour' : 'Donner mon avis'}
      </Link>
    </Carte>
  )
}

/** Sur la page d'un événement terminé. */
export default function InvitationRetour({ eventId }: { eventId: string }) {
  const [statut, setStatut] = useState<StatutRetour | null>(null)

  useEffect(() => {
    let actif = true
    fetch(`/api/events/${encodeURIComponent(eventId)}/retour`, { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(json => { if (actif && json) setStatut(json.statut ?? null) })
      .catch(() => { /* simple suggestion : rien à afficher */ })
    return () => { actif = false }
  }, [eventId])

  if (statut === 'a_donner' || statut === 'en_cours') return <CarteRetour eventId={eventId} nom={null} statut={statut} />
  if (statut === 'donne') {
    return (
      <p style={{ fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)', margin: 0, textAlign: 'center' }}>
        Ton retour sur cette sortie est enregistré. Merci&nbsp;!
      </p>
    )
  }
  return null
}

type EvenementListe = { id: string; name: string; retour?: StatutRetour | null; masque?: boolean }

/** Sur l'accueil : les sorties récentes sur lesquelles le retour reste à donner (deux au plus). */
export function RetoursEnAttente() {
  const [attente, setAttente] = useState<EvenementListe[]>([])

  useEffect(() => {
    let actif = true
    fetch('/api/events/mine', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(json => {
        if (!actif || !json) return
        const liste = (json.events ?? []) as EvenementListe[]
        // Un événement masqué ne relance pas sur l'accueil.
        setAttente(liste.filter(e => !e.masque && (e.retour === 'a_donner' || e.retour === 'en_cours')).slice(0, 2))
      })
      .catch(() => { /* simple suggestion : rien à afficher */ })
    return () => { actif = false }
  }, [])

  return (
    <>
      {attente.map(e => (
        <CarteRetour key={e.id} eventId={e.id} nom={e.name} statut={e.retour as 'a_donner' | 'en_cours'} />
      ))}
    </>
  )
}
