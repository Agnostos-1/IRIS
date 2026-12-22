// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import Mascotte from '../_components/Mascotte'
import { Carte } from '../_components/Ecran'
import { useInstallation, type Appareil } from '../_lib/installation'

/**
 * Page d'installation de l'appli (/app/installer, et /telecharger sur le site).
 *
 * Dans la portée du manifeste, pour que Chrome puisse proposer l'installation
 * depuis la page même ; ouverte sans connexion (voir proxy.ts). Sur Android,
 * le bouton ouvre directement la fenêtre d'installation du navigateur ; sinon,
 * il montre le geste à faire dans le menu. Sur ordinateur, un QR code ouvre la
 * page sur le téléphone. Le jour où l'appli sera sur le Play Store, le bouton
 * deviendra un lien vers sa fiche.
 */

const bouton: React.CSSProperties = {
  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%',
  minHeight: 52, borderRadius: 'var(--app-radius)', border: 'none', cursor: 'pointer',
  background: 'var(--app-grad)', color: 'var(--app-on-primary)', textDecoration: 'none',
  fontSize: 'var(--app-text-base)', fontWeight: 700, boxShadow: 'var(--app-shadow-sm)',
}
const boutonSecondaire: React.CSSProperties = {
  ...bouton, background: 'var(--app-surface)', color: 'var(--app-text)', boxShadow: 'none',
  border: '1px solid var(--app-border-strong)', fontWeight: 600,
}
const texte: React.CSSProperties = { fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)', lineHeight: 1.6, margin: 0 }

const ATOUTS: { titre: string; detail: string; d: string }[] = [
  { titre: 'Tes sorties en un coup d\u2019œil', detail: 'Chaque événement, où il en est, et ce qu\u2019on attend de toi.', d: 'M8 2v4M16 2v4M3 9h18M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z' },
  { titre: 'Répondre en quelques gestes', detail: 'Disponibilités, activités, vote : pensé pour le pouce.', d: 'M9 11V5a2 2 0 0 1 4 0v6M13 10a2 2 0 0 1 4 0v2M17 11a2 2 0 0 1 4 0v4a7 7 0 0 1-7 7h-1a7 7 0 0 1-6-3.4L4 15a2 2 0 0 1 3.4-2L9 15' },
  { titre: 'Ton profil, en jouant', detail: 'Quelques cartes à glisser avec Iris, et IRIS connaît tes goûts.', d: 'M12 21l-8-5V8l8-5 8 5v8zM12 21V12M4 8l8 4 8-4' },
]

function Icone({ d, taille = 20 }: { d: string; taille?: number }) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}

/** Petits pictogrammes des menus de navigateur, dans le texte des étapes. */
const MENU_POINTS = <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-label="menu" role="img" style={{ display: 'inline-block', verticalAlign: '-3px' }}><circle cx="12" cy="5" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="12" cy="19" r="2" /></svg>
const PARTAGE_IOS = <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-label="Partager" role="img" style={{ display: 'inline-block', verticalAlign: '-3px' }}><path d="M12 3v12M8 7l4-4 4 4M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" /></svg>

function Etapes({ appareil }: { appareil: Appareil }) {
  const etapes: React.ReactNode[] = appareil === 'iphone'
    ? [<>Ouvre cette page dans Safari.</>, <>Touche {PARTAGE_IOS} <strong>Partager</strong>, en bas de l&apos;écran.</>, <>Choisis <strong>Sur l&apos;écran d&apos;accueil</strong>, puis <strong>Ajouter</strong>.</>]
    : [<>Ouvre le menu {MENU_POINTS} du navigateur, en haut à droite (en bas sur Samsung Internet).</>, <>Choisis <strong>Installer l&apos;application</strong> ou <strong>Ajouter à l&apos;écran d&apos;accueil</strong>.</>, <>Confirme : IRIS apparaît avec tes autres applis.</>]
  return (
    <Carte>
      <h2 style={{ fontSize: 'var(--app-text-base)', fontWeight: 800, margin: '0 0 var(--app-space-3)', color: 'var(--app-text)' }}>
        {appareil === 'iphone' ? 'Sur iPhone, en trois gestes' : 'Depuis le menu du navigateur'}
      </h2>
      <ol style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 'var(--app-space-3)' }}>
        {etapes.map((e, i) => (
          <li key={i} style={{ display: 'flex', gap: 'var(--app-space-3)', alignItems: 'flex-start' }}>
            <span aria-hidden="true" style={{
              flexShrink: 0, width: 24, height: 24, borderRadius: '50%', display: 'grid', placeItems: 'center',
              background: 'var(--app-primary-dim)', color: 'var(--app-on-primary)', fontSize: 'var(--app-text-xs)', fontWeight: 800,
            }}>{i + 1}</span>
            <span style={{ ...texte, color: 'var(--app-text)', minWidth: 0 }}>{e}</span>
          </li>
        ))}
      </ol>
      {appareil !== 'iphone' && (
        <p style={{ ...texte, fontSize: 'var(--app-text-xs)', marginTop: 'var(--app-space-3)' }}>
          Si ton navigateur ne le propose pas, IRIS est peut-être déjà installée : cherche-la sur ton écran d&apos;accueil.
        </p>
      )}
    </Carte>
  )
}

/** QR code de cette page, pour l'ouvrir sur le téléphone (encodé dans le navigateur, sans appel réseau). */
function CodeQR({ lien }: { lien: string }) {
  const [matrice, setMatrice] = useState<boolean[][] | null>(null)
  useEffect(() => {
    let vivant = true
    import('../_lib/qr').then(({ encoderQR }) => { if (vivant) setMatrice(encoderQR(lien)) }).catch(() => {})
    return () => { vivant = false }
  }, [lien])
  if (!matrice) return <div style={{ width: 180, height: 180, borderRadius: 'var(--app-radius-sm)', background: 'var(--app-surface-2)' }} />
  const marge = 2, total = matrice.length + marge * 2
  return (
    // Fond clair imposé : les lecteurs attendent des modules foncés sur fond clair.
    <div style={{ padding: 10, background: '#FFFFFF', borderRadius: 'var(--app-radius-sm)' }}>
      <svg width="160" height="160" viewBox={`0 0 ${total} ${total}`} shapeRendering="crispEdges" role="img" aria-label="QR code de la page d'installation">
        <rect width={total} height={total} fill="#FFFFFF" />
        {matrice.map((ligne, y) => ligne.map((noir, x) => noir
          ? <rect key={`${x}-${y}`} x={x + marge} y={y + marge} width={1} height={1} fill="#0B0714" />
          : null))}
      </svg>
    </div>
  )
}

function Action() {
  const { etat, appareil, installer } = useInstallation()
  const [etapes, setEtapes] = useState(false)
  const [lien, setLien] = useState('')
  // Adresse de la page, pour le QR code : connue seulement dans le navigateur.
  useEffect(() => { setLien(`${window.location.origin}/app/installer`) }, []) // eslint-disable-line react-hooks/set-state-in-effect

  if (etat === 'inconnu' || appareil === null) return <div style={{ minHeight: 52 }} />

  if (etat === 'dans_appli' || etat === 'installee') {
    return (
      <div style={{ display: 'grid', gap: 'var(--app-space-3)' }}>
        <Carte style={{ textAlign: 'center' }}>
          <p style={{ ...texte, color: 'var(--app-text)', fontWeight: 700, fontSize: 'var(--app-text-base)' }}>
            {etat === 'dans_appli' ? 'IRIS est installée sur ce téléphone.' : 'C\u2019est fait\u00a0!'}
          </p>
          {etat === 'installee' && (
            <p style={{ ...texte, marginTop: 6 }}>Tu trouveras IRIS sur ton écran d&apos;accueil, avec tes autres applis.</p>
          )}
        </Carte>
        <Link href="/app" style={etat === 'dans_appli' ? bouton : boutonSecondaire}>
          {etat === 'dans_appli' ? 'Aller à l\u2019accueil' : 'Continuer dans le navigateur'}
        </Link>
      </div>
    )
  }

  if (appareil === 'ordinateur') {
    return (
      <Carte style={{ display: 'flex', gap: 'var(--app-space-4)', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center' }}>
        {lien && <CodeQR lien={lien} />}
        <div style={{ flex: '1 1 200px', minWidth: 0 }}>
          <h2 style={{ fontSize: 'var(--app-text-base)', fontWeight: 800, margin: '0 0 6px', color: 'var(--app-text)' }}>
            Scanne ce code avec ton téléphone
          </h2>
          <p style={texte}>
            L&apos;appli est faite pour le téléphone : le code y ouvre cette page, d&apos;où tu l&apos;installes.
            Sur ordinateur, tout reste disponible sur le <Link href="/" style={{ color: 'var(--app-primary)' }}>site</Link>.
          </p>
        </div>
      </Carte>
    )
  }

  const surInstaller = async () => {
    if ((await installer()) === 'indisponible') setEtapes(true)
  }

  return (
    <div style={{ display: 'grid', gap: 'var(--app-space-3)' }}>
      {appareil === 'android' && (
        <button type="button" style={bouton} onClick={() => void surInstaller()}>
          <Icone d="M12 3v12M7 10l5 5 5-5M5 21h14" />
          Installer l&apos;appli
        </button>
      )}
      {(etapes || appareil === 'iphone') && <Etapes appareil={appareil} />}
      {appareil === 'android' && !etapes && (
        <p style={{ ...texte, fontSize: 'var(--app-text-xs)', textAlign: 'center' }}>
          {etat === 'proposable'
            ? 'Ton navigateur te demandera de confirmer.'
            : 'Si rien ne s\u2019ouvre, on te montre le geste à faire dans le menu.'}
        </p>
      )}
    </div>
  )
}

export default function InstallerPage() {
  return (
    <div style={{
      maxWidth: 560, margin: '0 auto', minWidth: 0,
      padding: 'calc(env(safe-area-inset-top, 0px) + var(--app-space-6)) var(--app-space-5) var(--app-space-8)',
      display: 'grid', gap: 'var(--app-space-5)',
    }}>
      <Mascotte pose="tablette" grand titre="Emporte IRIS avec toi"
        apres={['Installe l\u2019appli sur ton téléphone : elle s\u2019ouvre depuis ton écran d\u2019accueil, sans passer par le navigateur.']} />

      <Action />

      <div style={{ display: 'grid', gap: 'var(--app-space-3)' }}>
        {ATOUTS.map(a => (
          <div key={a.titre} style={{ display: 'flex', gap: 'var(--app-space-3)', alignItems: 'flex-start' }}>
            <span style={{
              flexShrink: 0, width: 40, height: 40, borderRadius: 'var(--app-radius-sm)', display: 'grid', placeItems: 'center',
              background: 'var(--app-surface-2)', color: 'var(--app-primary)',
            }}>
              <Icone d={a.d} />
            </span>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 'var(--app-text-base)', fontWeight: 700, color: 'var(--app-text)' }}>{a.titre}</div>
              <p style={texte}>{a.detail}</p>
            </div>
          </div>
        ))}
      </div>

      <p style={{ ...texte, fontSize: 'var(--app-text-xs)', textAlign: 'center' }}>
        L&apos;appli s&apos;installe directement depuis le navigateur, sans passer par un store.
        Elle utilise ton compte IRIS habituel.
      </p>
    </div>
  )
}
