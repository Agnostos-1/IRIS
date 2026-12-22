// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

'use client'

import { useEffect, useState } from 'react'

/**
 * QR code de la page d'installation, à scanner avec le téléphone. Encodé dans
 * le navigateur, sans appel réseau ; l'adresse suit le domaine affiché (site
 * principal ou adresse Vercel).
 */
export default function CodeQR() {
  const [donnees, setDonnees] = useState<{ matrice: boolean[][]; adresse: string } | null>(null)

  useEffect(() => {
    let vivant = true
    const lien = `${window.location.origin}/telecharger`
    import('@/app/app/_lib/qr')
      .then(({ encoderQR }) => { if (vivant) setDonnees({ matrice: encoderQR(lien), adresse: lien.replace(/^https?:\/\//, '') }) })
      .catch(() => {})
    return () => { vivant = false }
  }, [])

  if (!donnees) return <div className="w-[196px] h-[196px] rounded-2xl bg-slate-100" aria-hidden="true" />

  const { matrice, adresse } = donnees
  const marge = 2, total = matrice.length + marge * 2
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="p-3 bg-white rounded-2xl border border-slate-200 shadow-sm">
        <svg width="172" height="172" viewBox={`0 0 ${total} ${total}`} shapeRendering="crispEdges" role="img"
          aria-label="QR code de la page d'installation de l'appli">
          <rect width={total} height={total} fill="#FFFFFF" />
          {matrice.map((ligne, y) => ligne.map((noir, x) => noir
            ? <rect key={`${x}-${y}`} x={x + marge} y={y + marge} width={1} height={1} fill="#0B0714" />
            : null))}
        </svg>
      </div>
      <span className="text-xs text-slate-500 font-mono">{adresse}</span>
    </div>
  )
}
