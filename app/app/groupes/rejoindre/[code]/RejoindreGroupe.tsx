// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Ecran, { Carte } from '../../../_components/Ecran'
import { rejoindreParCode } from '../../../_lib/groupes'

/** Confirmation avant d'entrer dans un groupe ouvert par un lien d'invitation. */
export default function RejoindreGroupe({
  code, nom, description, nombreMembres,
}: {
  code: string
  nom: string
  description: string | null
  nombreMembres: number
}) {
  const router = useRouter()
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  async function rejoindre() {
    setEnvoi(true)
    setErreur(null)
    try {
      const id = await rejoindreParCode(code)
      router.replace(`/app/groupes/${id}`)
    } catch (e) {
      setErreur(e instanceof Error && e.message ? e.message : 'Connexion impossible.')
      setEnvoi(false)
    }
  }

  return (
    <Ecran titre="Invitation" sousTitre={"On t\u2019invite dans un groupe"}>
      <Carte style={{ padding: 'var(--app-space-4)' }}>
        <h2 style={{
          fontSize: 'var(--app-text-lg)', fontWeight: 800, color: 'var(--app-text)',
          margin: 0, overflowWrap: 'anywhere',
        }}>
          {nom}
        </h2>
        {description && (
          <p style={{
            fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)',
            margin: 'var(--app-space-1) 0 0', lineHeight: 1.5, overflowWrap: 'anywhere',
          }}>
            {description}
          </p>
        )}
        <p style={{
          fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
          margin: 'var(--app-space-2) 0 var(--app-space-4)',
        }}>
          {nombreMembres <= 1 ? `${nombreMembres} membre` : `${nombreMembres} membres`}
        </p>
        <p style={{
          fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)',
          margin: '0 0 var(--app-space-4)', lineHeight: 1.5,
        }}>
          En le rejoignant, tu verras ses événements et tu pourras y répondre.
          Les autres membres verront ton nom.
        </p>
        <button
          type="button"
          onClick={rejoindre}
          disabled={envoi}
          style={{
            width: '100%', minHeight: 48, border: 'none', borderRadius: 'var(--app-radius-sm)',
            background: 'var(--app-grad)', color: 'var(--app-on-primary)',
            fontSize: 'var(--app-text-sm)', fontWeight: 700,
            cursor: envoi ? 'default' : 'pointer', opacity: envoi ? 0.6 : 1,
          }}
        >
          {envoi ? 'Un instant\u2026' : 'Rejoindre le groupe'}
        </button>
        {erreur && (
          <p role="alert" style={{
            fontSize: 'var(--app-text-xs)', color: 'var(--app-danger)',
            margin: 'var(--app-space-3) 0 0', lineHeight: 1.5,
          }}>
            {erreur}
          </p>
        )}
      </Carte>
    </Ecran>
  )
}
