// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { estMobile } from '@/lib/appareil'
import { cheminInvitation, rejoindreParLienEvenement } from '@/lib/invitation'
import Ecran, { Carte } from '../../_components/Ecran'

/**
 * Lien d'invitation à un événement, version application.
 *
 * Placé sous /app pour être dans la portée du manifeste : sur un téléphone où
 * l'application est installée, Android ouvre ce lien directement dans
 * l'application — vérifié sur appareil réel — alors qu'un lien /join finit
 * toujours dans le navigateur.
 *
 * Volontairement exclu de la protection de proxy.ts, comme /join : la page
 * doit d'abord aiguiller un ordinateur vers le site, et ne demander la
 * connexion qu'ensuite.
 */
export default async function RejoindrePage({
  params,
}: {
  params: Promise<{ code: string }>
}) {
  const { code } = await params

  // Sur ordinateur, le parcours du site, inchangé : page d'invitation
  // introuvable, connexion et adhésion y sont déjà gérées.
  if (!estMobile((await headers()).get('user-agent'))) {
    redirect(`/join/${encodeURIComponent(code)}`)
  }

  const admin = createAdminClient()
  const { data: evenement } = await admin
    .from('events')
    .select('id, group_id, group_ids')
    .eq('invite_code', code.toUpperCase())
    .single()

  if (!evenement) return <InvitationIntrouvable />

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect(`/app/connexion?next=${encodeURIComponent(cheminInvitation(code))}`)
  }

  await rejoindreParLienEvenement(admin, evenement, user)
  redirect(`/app/evenements/${evenement.id}`)
}

function InvitationIntrouvable() {
  return (
    <Ecran titre="Invitation introuvable">
      <Carte style={{ padding: 'var(--app-space-4)' }}>
        <p style={{
          fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)',
          margin: '0 0 var(--app-space-4)', lineHeight: 1.5,
        }}>
          Ce lien d&apos;invitation est invalide ou l&apos;événement n&apos;existe plus.
          Vérifie le lien ou demandes-en un nouveau à l&apos;organisateur.
        </p>
        <Link href="/app" style={{
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          minHeight: 44, borderRadius: 'var(--app-radius-sm)',
          background: 'var(--app-grad)', color: 'var(--app-on-primary)',
          fontSize: 'var(--app-text-sm)', fontWeight: 700, textDecoration: 'none',
        }}>
          Retour à l&apos;accueil
        </Link>
      </Carte>
    </Ecran>
  )
}
