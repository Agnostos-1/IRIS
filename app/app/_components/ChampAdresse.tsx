// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

'use client'

import { useState } from 'react'
import { rechercherAdresse, type AdresseTrouvee } from '../_lib/profil'

/**
 * Adresse géolocalisée : l'adresse retenue, puis une recherche sur le même
 * service que le web. Le web utilise un composant d'autocomplétion habillé
 * pour le thème clair ; celui-ci est fait pour le thème sombre de l'appli.
 * Sert au profil (adresse habituelle) et aux disponibilités (adresse propre à
 * un événement).
 */
export default function ChampAdresse({
  libelle, lat, lng, onChange,
  vide = 'Aucune adresse enregistrée',
  localisee: texteLocalisee = 'Adresse géolocalisée — les distances partiront de ce point.',
  nonLocalisee = 'Non géolocalisée — aucune distance ne peut être calculée.',
}: {
  libelle: string | null
  lat: number | null
  lng: number | null
  onChange: (libelle: string | null, lat: number | null, lng: number | null) => void
  /** Texte affiché quand aucune adresse n'est retenue. */
  vide?: string
  localisee?: string
  /** Sous le texte « vide » ou une adresse sans position ; null pour ne rien afficher. */
  nonLocalisee?: string | null
}) {
  const [requete, setRequete] = useState('')
  const [resultats, setResultats] = useState<AdresseTrouvee[]>([])
  const [recherche, setRecherche] = useState<'repos' | 'encours' | 'vide' | 'echec'>('repos')

  const localisee = lat != null && lng != null

  async function chercher() {
    if (requete.trim().length < 3) return
    setRecherche('encours')
    try {
      const trouves = await rechercherAdresse(requete)
      setResultats(trouves)
      setRecherche(trouves.length === 0 ? 'vide' : 'repos')
    } catch {
      setResultats([])
      setRecherche('echec')
    }
  }

  return (
    <>
      <div style={{
        padding: 'var(--app-space-3)',
        borderRadius: 'var(--app-radius-sm)',
        background: 'var(--app-surface-2)',
        border: `1px solid ${localisee ? 'var(--app-success)' : 'var(--app-border)'}`,
        marginBottom: 'var(--app-space-3)',
      }}>
        <span style={{
          display: 'block', fontSize: 'var(--app-text-sm)',
          color: libelle ? 'var(--app-text)' : 'var(--app-text-dim)',
          overflowWrap: 'anywhere', lineHeight: 1.5,
        }}>
          {libelle || vide}
        </span>
        {(localisee || nonLocalisee) && (
          <span style={{
            display: 'block', marginTop: 4, fontSize: 10,
            color: localisee ? 'var(--app-success)' : 'var(--app-warning)',
          }}>
            {localisee ? texteLocalisee : nonLocalisee}
          </span>
        )}
      </div>

      <div style={{ display: 'flex', gap: 'var(--app-space-2)', flexWrap: 'wrap' }}>
        <input
          type="text"
          value={requete}
          onChange={e => setRequete(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); chercher() } }}
          placeholder="Rechercher une adresse"
          style={{ ...champStyle, flex: 1, minWidth: 140, width: 'auto' }}
        />
        <button
          type="button"
          onClick={chercher}
          disabled={recherche === 'encours' || requete.trim().length < 3}
          style={{
            flex: '0 0 auto', padding: '0 var(--app-space-4)',
            borderRadius: 'var(--app-radius-sm)', border: 'none',
            background: requete.trim().length < 3 ? 'var(--app-surface-2)' : 'var(--app-grad)',
            color: requete.trim().length < 3 ? 'var(--app-text-dim)' : 'var(--app-on-primary)',
            fontSize: 'var(--app-text-sm)', fontWeight: 700,
            cursor: requete.trim().length < 3 ? 'default' : 'pointer',
          }}
        >
          {recherche === 'encours' ? '…' : 'Chercher'}
        </button>
      </div>

      {recherche === 'vide' && (
        <p style={{ fontSize: 'var(--app-text-xs)', color: 'var(--app-text-muted)', margin: 'var(--app-space-3) 0 0' }}>
          Aucune adresse trouvée. Essayez d&apos;être plus précis, avec la ville.
        </p>
      )}
      {recherche === 'echec' && (
        <p style={{ fontSize: 'var(--app-text-xs)', color: 'var(--app-danger)', margin: 'var(--app-space-3) 0 0' }}>
          Recherche indisponible pour le moment.
        </p>
      )}

      {resultats.length > 0 && (
        <div style={{ display: 'grid', gap: 'var(--app-space-2)', marginTop: 'var(--app-space-3)' }}>
          {resultats.map((r, i) => (
            <button
              key={i}
              type="button"
              onClick={() => {
                onChange(r.libelle, r.lat, r.lng)
                setResultats([])
                setRequete('')
              }}
              style={{
                textAlign: 'left', padding: 'var(--app-space-3)',
                borderRadius: 'var(--app-radius-sm)',
                border: '1px solid var(--app-border)',
                background: 'transparent', color: 'var(--app-text-muted)',
                fontSize: 'var(--app-text-sm)', cursor: 'pointer',
                lineHeight: 1.5, overflowWrap: 'anywhere', minWidth: 0,
              }}
            >
              {r.libelle}
            </button>
          ))}
        </div>
      )}
    </>
  )
}

const champStyle: React.CSSProperties = {
  width: '100%',
  padding: '10px 12px',
  borderRadius: 'var(--app-radius-sm)',
  border: '1.5px solid var(--app-border-strong)',
  background: 'var(--app-bg-elev)',
  color: 'var(--app-text)',
  outline: 'none',
  boxSizing: 'border-box',
}
