// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import Ecran, { Carte } from '../_components/Ecran'
import { chargerGroupes, type ResumeGroupe } from '../_lib/groupes'

type Etat =
  | { nom: 'chargement' }
  | { nom: 'erreur'; message: string }
  | { nom: 'pret'; groupes: ResumeGroupe[] }

export default function GroupesApp() {
  const [etat, setEtat] = useState<Etat>({ nom: 'chargement' })

  const charger = useCallback(async () => {
    try {
      setEtat({ nom: 'pret', groupes: await chargerGroupes() })
    } catch (e) {
      setEtat({ nom: 'erreur', message: e instanceof Error && e.message ? e.message : 'Connexion impossible.' })
    }
  }, [])

  // Même motif que la liste des événements : tout setEtat suit l'await.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { charger() }, [charger])

  const invitations = etat.nom === 'pret' ? etat.groupes.filter(g => g.myStatus === 'invited') : []
  const miens = etat.nom === 'pret' ? etat.groupes.filter(g => g.myStatus === 'active') : []

  return (
    <Ecran titre="Groupes" sousTitre="Les personnes avec qui tu organises">
      <Link href="/app/groupes/nouveau" style={boutonNouveau}>
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
        Nouveau groupe
      </Link>

      {etat.nom === 'chargement' && (
        <div style={{ display: 'grid', gap: 'var(--app-space-3)' }}>
          {[0, 1].map(i => (
            <Carte key={i} style={{ padding: 'var(--app-space-4)' }}>
              <div style={{ height: 16, width: '55%', borderRadius: 6, background: 'var(--app-surface-2)' }} />
              <div style={{ height: 11, width: '30%', borderRadius: 6, marginTop: 10, background: 'var(--app-surface-2)' }} />
            </Carte>
          ))}
        </div>
      )}

      {etat.nom === 'erreur' && (
        <Carte>
          <p style={{ fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)', margin: '0 0 var(--app-space-4)', lineHeight: 1.6 }}>
            {etat.message}
          </p>
          <button onClick={() => { setEtat({ nom: 'chargement' }); charger() }} style={boutonPlein}>
            Réessayer
          </button>
        </Carte>
      )}

      {etat.nom === 'pret' && etat.groupes.length === 0 && (
        <Carte>
          <p style={{ fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)', margin: 0, lineHeight: 1.6 }}>
            Tu n&apos;as pas encore de groupe. Crée-le, puis envoie son lien
            d&apos;invitation à tes proches : chaque événement s&apos;organise
            avec un ou plusieurs groupes.
          </p>
        </Carte>
      )}

      {invitations.length > 0 && (
        <section style={{ marginBottom: 'var(--app-space-5)' }}>
          <h2 style={titreSection}>{`Invitations (${invitations.length})`}</h2>
          <div style={{ display: 'grid', gap: 'var(--app-space-3)' }}>
            {invitations.map(g => <CarteGroupe key={g.id} groupe={g} />)}
          </div>
        </section>
      )}

      {miens.length > 0 && (
        <section>
          {invitations.length > 0 && <h2 style={titreSection}>Mes groupes</h2>}
          <div style={{ display: 'grid', gap: 'var(--app-space-3)' }}>
            {miens.map(g => <CarteGroupe key={g.id} groupe={g} />)}
          </div>
        </section>
      )}
    </Ecran>
  )
}

function CarteGroupe({ groupe }: { groupe: ResumeGroupe }) {
  const invite = groupe.myStatus === 'invited'
  return (
    <Link href={`/app/groupes/${groupe.id}`} style={{
      display: 'block', textDecoration: 'none', color: 'inherit',
      borderRadius: 'var(--app-radius)', WebkitTapHighlightColor: 'transparent',
    }}>
      <Carte style={{
        padding: 'var(--app-space-4)',
        // Pas de borderColor: undefined : React l'appliquerait comme une valeur
        // vide, qui efface la couleur de la bordure de Carte (elle prend alors
        // celle du texte).
        ...(invite ? { borderColor: 'var(--app-primary)' } : {}),
      }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 'var(--app-space-3)' }}>
          <h3 style={{
            flex: 1, minWidth: 0, overflowWrap: 'anywhere',
            fontSize: 'var(--app-text-base)', fontWeight: 700, color: 'var(--app-text)',
            margin: 0, lineHeight: 1.3,
          }}>
            {groupe.name}
          </h3>
          {(groupe.isOwner || invite) && (
            <span style={{
              flexShrink: 0, fontSize: 'var(--app-text-xs)', fontWeight: 700,
              color: 'var(--app-primary)', background: 'var(--app-surface-2)',
              padding: '4px 10px', borderRadius: 'var(--app-radius-full)',
            }}>
              {invite ? 'À accepter' : 'Propriétaire'}
            </span>
          )}
        </div>
        {groupe.description && (
          <p style={{
            fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)',
            margin: 'var(--app-space-1) 0 0', lineHeight: 1.5, overflowWrap: 'anywhere',
          }}>
            {groupe.description}
          </p>
        )}
        <p style={{ fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)', margin: 'var(--app-space-2) 0 0' }}>
          {groupe.memberCount <= 1 ? `${groupe.memberCount} membre` : `${groupe.memberCount} membres`}
        </p>
      </Carte>
    </Link>
  )
}

const titreSection: React.CSSProperties = {
  fontSize: 'var(--app-text-xs)', fontWeight: 700, textTransform: 'uppercase',
  letterSpacing: '0.06em', color: 'var(--app-text-dim)', margin: '0 0 var(--app-space-2)',
}

const boutonNouveau: React.CSSProperties = {
  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
  minHeight: 48, marginBottom: 'var(--app-space-4)',
  borderRadius: 'var(--app-radius)',
  background: 'var(--app-grad)', color: 'var(--app-on-primary)',
  fontSize: 'var(--app-text-sm)', fontWeight: 700,
  textDecoration: 'none', WebkitTapHighlightColor: 'transparent',
}

const boutonPlein: React.CSSProperties = {
  width: '100%', minHeight: 44, borderRadius: 'var(--app-radius-sm)', border: 'none',
  background: 'var(--app-grad)', color: 'var(--app-on-primary)',
  fontSize: 'var(--app-text-sm)', fontWeight: 700, cursor: 'pointer',
}
