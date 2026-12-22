// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

'use client'

import { CATEGORIES_CONTRAINTES, CONTRAINTES } from '../_lib/profil'

/**
 * Champs de choix communs à la page Profil et au premier lancement : une
 * rangée de boutons à choix unique, et les contraintes fortes en puces.
 */

export function Choix({
  options, valeur, onChange,
}: {
  options: { valeur: string | number; libelle: string; detail?: string }[]
  valeur: string | number
  onChange: (v: string | number) => void
}) {
  return (
    <div style={{ display: 'flex', gap: 'var(--app-space-2)', flexWrap: 'wrap' }}>
      {options.map(option => {
        const actif = option.valeur === valeur
        return (
          <button
            key={option.valeur}
            type="button"
            aria-pressed={actif}
            onClick={() => onChange(option.valeur)}
            style={{
              flex: '1 1 0', minWidth: 72,
              display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center', gap: 1,
              padding: 'var(--app-space-2)',
              borderRadius: 'var(--app-radius-sm)',
              border: `1.5px solid ${actif ? 'var(--app-primary)' : 'var(--app-border)'}`,
              background: actif ? 'rgba(139, 92, 246, 0.16)' : 'transparent',
              color: actif ? 'var(--app-text)' : 'var(--app-text-muted)',
              cursor: 'pointer',
            }}
          >
            <span style={{
              fontSize: 'var(--app-text-sm)', fontWeight: actif ? 700 : 600,
              overflowWrap: 'anywhere',
            }}>
              {option.libelle}
            </span>
            {option.detail && (
              <span style={{ fontSize: 10, color: 'var(--app-text-dim)', overflowWrap: 'anywhere' }}>
                {option.detail}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

/** Contraintes fortes, rangées par catégorie ; une puce active vaut true. */
export function ChoixContraintes({
  valeur, onChange,
}: {
  valeur: Record<string, boolean> | null
  onChange: (contraintes: Record<string, boolean>) => void
}) {
  return (
    <div style={{ display: 'grid', gap: 'var(--app-space-4)' }}>
      {CATEGORIES_CONTRAINTES.map(categorie => (
        <div key={categorie} style={{ minWidth: 0 }}>
          <span style={{
            display: 'block', fontSize: 10, fontWeight: 700,
            textTransform: 'uppercase', letterSpacing: '0.06em',
            color: 'var(--app-text-dim)', marginBottom: 'var(--app-space-2)',
          }}>
            {categorie}
          </span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--app-space-2)' }}>
            {CONTRAINTES.filter(c => c.categorie === categorie).map(contrainte => {
              const actif = valeur?.[contrainte.cle] === true
              return (
                <button
                  key={contrainte.cle}
                  type="button"
                  aria-pressed={actif}
                  onClick={() => onChange({ ...(valeur ?? {}), [contrainte.cle]: !actif })}
                  style={{
                    minHeight: 38,
                    padding: '0 var(--app-space-3)',
                    borderRadius: 'var(--app-radius-full)',
                    border: `1.5px solid ${actif ? 'var(--app-primary)' : 'var(--app-border)'}`,
                    background: actif ? 'var(--app-primary)' : 'transparent',
                    color: actif ? 'var(--app-on-primary)' : 'var(--app-text-muted)',
                    fontSize: 'var(--app-text-xs)',
                    fontWeight: actif ? 700 : 500,
                    cursor: 'pointer',
                    minWidth: 0, overflowWrap: 'anywhere',
                  }}
                >
                  {contrainte.libelle}
                </button>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}
