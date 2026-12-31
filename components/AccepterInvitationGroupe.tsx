// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

/** Bandeau d'une personne invitée dans un groupe, avec le bouton pour le rejoindre. */
export default function AccepterInvitationGroupe({ groupId }: { groupId: string }) {
  const router = useRouter()
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState('')

  async function accepter() {
    setEnvoi(true)
    setErreur('')
    try {
      const reponse = await fetch(`/api/groups/${encodeURIComponent(groupId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'accepter' }),
      })
      if (!reponse.ok) {
        const donnees = await reponse.json().catch(() => ({}))
        throw new Error(donnees.error)
      }
      // La page, relue par le serveur, retire ce bandeau.
      router.refresh()
    } catch (e) {
      setErreur((e instanceof Error && e.message) || 'Impossible de rejoindre le groupe. Réessaie.')
      setEnvoi(false)
    }
  }

  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap',
      padding: '14px 18px', borderRadius: 14, marginBottom: 20,
      background: 'white', border: '2px solid #DDD6FE',
    }}>
      <div style={{ flex: 1, minWidth: 200 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: '#4C1D95' }}>
          Tu es invité dans ce groupe
        </div>
        <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>
          Rejoins-le pour en devenir membre actif.
        </div>
        {erreur && (
          <div role="alert" style={{ fontSize: 12, color: '#991B1B', marginTop: 6 }}>{erreur}</div>
        )}
      </div>
      <button type="button" onClick={accepter} disabled={envoi} style={{
        padding: '10px 20px', borderRadius: 10, border: 'none',
        background: envoi ? '#E2E8F0' : 'linear-gradient(135deg, #4C1D95, #6D28D9)',
        color: envoi ? '#64748B' : 'white', fontWeight: 700, fontSize: 14,
        fontFamily: 'inherit', cursor: envoi ? 'default' : 'pointer',
      }}>
        {envoi ? 'Un instant…' : 'Rejoindre le groupe'}
      </button>
    </div>
  )
}
