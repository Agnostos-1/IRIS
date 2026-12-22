// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Ecran, { Carte } from '../../_components/Ecran'
import { creerGroupe } from '../../_lib/evenement'

/**
 * Création d'un groupe. Pas d'invitation par email ici, comme pour les
 * événements dans l'appli : la page du groupe, où l'on arrive ensuite, donne
 * son lien d'invitation à partager.
 */
export default function NouveauGroupeApp() {
  const router = useRouter()
  const [nom, setNom] = useState('')
  const [description, setDescription] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  async function creer(e: React.FormEvent) {
    e.preventDefault()
    if (!nom.trim() || envoi) return
    setEnvoi(true)
    setErreur(null)
    try {
      const id = await creerGroupe({ nom, description })
      router.replace(`/app/groupes/${id}`)
    } catch (err) {
      setErreur(err instanceof Error && err.message ? err.message : 'Création impossible.')
      setEnvoi(false)
    }
  }

  return (
    <Ecran titre="Nouveau groupe">
      <form onSubmit={creer}>
        <Carte style={{ padding: 'var(--app-space-4)', display: 'grid', gap: 'var(--app-space-4)' }}>
          <label style={{ display: 'grid', gap: 'var(--app-space-2)' }}>
            <span style={etiquette}>Nom</span>
            <input
              id="groupe-nom"
              type="text"
              value={nom}
              onChange={e => setNom(e.target.value)}
              maxLength={80}
              placeholder="Les amis du jeudi, la famille…"
              required
              style={champ}
            />
          </label>
          <label style={{ display: 'grid', gap: 'var(--app-space-2)' }}>
            <span style={etiquette}>Description (facultative)</span>
            <textarea
              id="groupe-description"
              value={description}
              onChange={e => setDescription(e.target.value)}
              maxLength={300}
              rows={3}
              style={{ ...champ, minHeight: 88, padding: 'var(--app-space-3)', resize: 'vertical' }}
            />
          </label>
          <p style={{ fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)', margin: 0, lineHeight: 1.5 }}>
            Tu pourras ensuite inviter ses membres par lien, depuis la page du
            groupe : pas d&apos;email à saisir, et rien qui risque d&apos;atterrir
            en indésirable.
          </p>
          {erreur && (
            <p role="alert" style={{ fontSize: 'var(--app-text-xs)', color: 'var(--app-danger)', margin: 0, overflowWrap: 'anywhere' }}>
              {erreur}
            </p>
          )}
          <div style={{ display: 'flex', gap: 'var(--app-space-2)' }}>
            <Link href="/app/groupes" style={boutonContour}>Annuler</Link>
            <button type="submit" disabled={!nom.trim() || envoi} style={{
              ...boutonPlein,
              opacity: !nom.trim() || envoi ? 0.5 : 1,
              cursor: !nom.trim() || envoi ? 'default' : 'pointer',
            }}>
              {envoi ? 'Création\u2026' : 'Créer le groupe'}
            </button>
          </div>
        </Carte>
      </form>
    </Ecran>
  )
}

const etiquette: React.CSSProperties = {
  fontSize: 'var(--app-text-xs)', fontWeight: 700, textTransform: 'uppercase',
  letterSpacing: '0.06em', color: 'var(--app-text-dim)',
}

const champ: React.CSSProperties = {
  width: '100%', minHeight: 48, padding: '0 var(--app-space-3)',
  borderRadius: 'var(--app-radius-sm)', border: '1.5px solid var(--app-border-strong)',
  background: 'var(--app-bg-elev)', color: 'var(--app-text)', outline: 'none',
  fontFamily: 'inherit', boxSizing: 'border-box',
}

const boutonPlein: React.CSSProperties = {
  flex: 1, minHeight: 48, border: 'none', borderRadius: 'var(--app-radius-sm)',
  background: 'var(--app-grad)', color: 'var(--app-on-primary)',
  fontSize: 'var(--app-text-sm)', fontWeight: 700,
}

const boutonContour: React.CSSProperties = {
  flex: '0 0 auto', minHeight: 48, padding: '0 var(--app-space-4)',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  borderRadius: 'var(--app-radius-sm)', border: '1.5px solid var(--app-border-strong)',
  color: 'var(--app-text)', fontSize: 'var(--app-text-sm)', fontWeight: 600,
  textDecoration: 'none',
}
