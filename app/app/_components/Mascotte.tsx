// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

'use client'

import { useEffect, useState } from 'react'

/**
 * Iris, la mascotte : une pose et une bulle où elle parle à la première
 * personne. Le texte s'écrit en une demi-seconde au plus ; un appui sur la
 * bulle l'affiche d'un coup, et rien ne s'anime si le téléphone demande moins
 * d'animations. Les lecteurs d'écran reçoivent le texte entier tout de suite.
 *
 * Images : public/mascotte/*.webp, détourées et ramenées à 720 px de haut
 * (les PNG d'origine restent à côté, ignorés par git).
 */

export type Pose = 'accueil' | 'explique' | 'tablette' | 'reflexion' | 'telephone'

const IMAGES: Record<Pose, { src: string; largeur: number }> = {
  accueil:   { src: '/mascotte/accueil.webp',   largeur: 495 },
  explique:  { src: '/mascotte/explique.webp',  largeur: 509 },
  tablette:  { src: '/mascotte/tablette.webp',  largeur: 364 },
  reflexion: { src: '/mascotte/reflexion.webp', largeur: 415 },
  telephone: { src: '/mascotte/telephone.webp', largeur: 472 },
}
const HAUTEUR_IMAGE = 720

/** Charge les poses à l'avance, pour qu'elles ne surgissent pas d'une page à l'autre. */
export function prechargerMascotte() {
  for (const { src } of Object.values(IMAGES)) {
    const image = new Image()
    image.src = src
  }
}

/** Durée de l'écriture d'une bulle, quelle que soit sa longueur. */
const DUREE_ECRITURE = 500

const LECTEUR_SEUL: React.CSSProperties = {
  position: 'absolute', width: 1, height: 1, padding: 0, margin: -1,
  overflow: 'hidden', clip: 'rect(0, 0, 0, 0)', whiteSpace: 'nowrap', border: 0,
}

/** Nombre de caractères affichés ; le second élément affiche tout. */
function useEcriture(total: number, anime: boolean) {
  const [affiches, setAffiches] = useState(anime ? 0 : total)
  useEffect(() => {
    if (!anime) return
    const reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const debut = performance.now()
    let image = 0
    const avancer = (maintenant: number) => {
      const n = reduit ? total : Math.min(total, Math.ceil(((maintenant - debut) / DUREE_ECRITURE) * total))
      setAffiches(n)
      if (n < total) image = requestAnimationFrame(avancer)
    }
    image = requestAnimationFrame(avancer)
    return () => cancelAnimationFrame(image)
  }, [total, anime])
  return [affiches, () => setAffiches(total)] as const
}

/**
 * Le reste du texte est rendu transparent plutôt qu'absent : la bulle a sa
 * taille finale dès le départ et rien ne saute pendant l'écriture.
 */
function Ecrit({ texte, debut, affiches }: { texte: string; debut: number; affiches: number }) {
  const k = Math.max(0, Math.min(texte.length, affiches - debut))
  // Écrit en entier : du texte simple, sans copie pour les lecteurs d'écran.
  if (k === texte.length) return <>{texte}</>
  return (
    <>
      <span aria-hidden="true">{texte.slice(0, k)}</span>
      <span aria-hidden="true" style={{ color: 'transparent' }}>{texte.slice(k)}</span>
      <span style={LECTEUR_SEUL}>{texte}</span>
    </>
  )
}

export default function Mascotte({ pose, grand = false, avant, titre, apres = [], anime = true }: {
  pose: Pose
  /** Grande mascotte au centre, bulle dessous ; sinon petite mascotte à gauche de la bulle. */
  grand?: boolean
  /** Réaction à la réponse précédente, en petit avant le titre. */
  avant?: string
  /** Ce qu'elle dit ou demande : le titre de la page. */
  titre: string
  /** Précisions, en plus petit. */
  apres?: string[]
  anime?: boolean
}) {
  const segments = [avant ?? '', titre, ...apres]
  const debuts: number[] = []
  let total = 0
  for (const s of segments) { debuts.push(total); total += s.length }
  const [affiches, toutAfficher] = useEcriture(total, anime)

  const image = IMAGES[pose]
  const hauteur = grand ? 'min(30vh, 250px)' : 'min(18vh, 136px)'

  const queue: React.CSSProperties = grand
    ? { top: -8, left: '50%', marginLeft: -7, borderTop: '1px solid var(--app-border-strong)', borderLeft: '1px solid var(--app-border-strong)' }
    : { top: 26, left: -8, borderLeft: '1px solid var(--app-border-strong)', borderBottom: '1px solid var(--app-border-strong)' }

  const bulle = (
    // L'appui sur la bulle ne fait qu'accélérer l'écriture ; le texte entier est déjà lu par les lecteurs d'écran.
    <div className="iris-bulle" onClick={toutAfficher} style={{
      position: 'relative', flex: 1, minWidth: 0, boxSizing: 'border-box', width: grand ? '100%' : undefined,
      background: 'var(--app-surface)', border: '1px solid var(--app-border-strong)',
      borderRadius: 18, padding: '12px 14px',
    }}>
      <span aria-hidden="true" style={{
        position: 'absolute', width: 14, height: 14, background: 'var(--app-surface)', transform: 'rotate(45deg)', ...queue,
      }} />
      {avant && (
        <p style={{ position: 'relative', margin: '0 0 4px', fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)', lineHeight: 1.45 }}>
          <Ecrit texte={avant} debut={debuts[0]} affiches={affiches} />
        </p>
      )}
      <h1 style={{
        position: 'relative', margin: 0, color: 'var(--app-text)', fontWeight: 800, letterSpacing: '-0.01em', lineHeight: 1.25,
        fontSize: grand ? 'var(--app-text-xl)' : 'var(--app-text-lg)',
      }}>
        <Ecrit texte={titre} debut={debuts[1]} affiches={affiches} />
      </h1>
      {apres.map((texte, i) => (
        <p key={i} style={{ position: 'relative', margin: '8px 0 0', fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)', lineHeight: 1.55 }}>
          <Ecrit texte={texte} debut={debuts[2 + i]} affiches={affiches} />
        </p>
      ))}
    </div>
  )

  return (
    <div style={{
      display: 'flex', flexDirection: grand ? 'column' : 'row', alignItems: grand ? 'center' : 'flex-start',
      gap: grand ? 16 : 10,
    }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- image déjà dimensionnée et compressée, servie telle quelle */}
      <img className="iris-mascotte" src={image.src} alt="" width={image.largeur} height={HAUTEUR_IMAGE}
        style={{ display: 'block', flexShrink: 0, height: hauteur, width: 'auto' }} />
      {bulle}
    </div>
  )
}
