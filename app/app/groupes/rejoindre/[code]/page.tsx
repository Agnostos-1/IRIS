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
import { cheminInvitationGroupe } from '@/lib/invitation'
import Ecran, { Carte } from '../../../_components/Ecran'
import RejoindreGroupe from './RejoindreGroupe'

/**
 * Lien d'invitation à un groupe, version application : même principe que
 * /app/rejoindre/<code> pour un événement (portée du manifeste, ordinateur
 * renvoyé vers le site, exempté de la protection de proxy.ts).
 *
 * À la différence du lien d'événement, l'adhésion n'est pas faite à
 * l'ouverture du lien : la page demande confirmation, comme le site. Entrer
 * dans un groupe donne accès à ses événements et fait figurer son nom dans la
 * liste des membres ; un aperçu de lien ouvert par une messagerie ne doit pas
 * suffire à le faire.
 */
export default async function RejoindreGroupePage({
  params,
}: {
  params: Promise<{ code: string }>
}) {
  const { code } = await params

  if (!estMobile((await headers()).get('user-agent'))) {
    redirect(`/join/group/${encodeURIComponent(code)}`)
  }

  const admin = createAdminClient()
  const { data: groupe } = await admin
    .from('groups')
    .select('id, name, description')
    .eq('invite_code', code)
    .is('deleted_at', null)
    .maybeSingle()

  if (!groupe) return <InvitationIntrouvable />

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    redirect(`/app/connexion?next=${encodeURIComponent(cheminInvitationGroupe(code))}`)
  }

  const { data: adhesion } = await admin
    .from('group_members')
    .select('status')
    .eq('group_id', groupe.id)
    .eq('user_id', user.id)
    .maybeSingle()
  const { data: proprietaire } = await admin
    .from('groups').select('id').eq('id', groupe.id).eq('owner_id', user.id).maybeSingle()
  if (adhesion?.status === 'active' || proprietaire) redirect(`/app/groupes/${groupe.id}`)

  const { count } = await admin
    .from('group_members')
    .select('*', { count: 'exact', head: true })
    .eq('group_id', groupe.id)
    .eq('status', 'active')

  return (
    <RejoindreGroupe
      code={code}
      nom={groupe.name}
      description={groupe.description ?? null}
      nombreMembres={count ?? 0}
    />
  )
}

function InvitationIntrouvable() {
  return (
    <Ecran titre="Invitation introuvable">
      <Carte style={{ padding: 'var(--app-space-4)' }}>
        <p style={{
          fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)',
          margin: '0 0 var(--app-space-4)', lineHeight: 1.5,
        }}>
          Ce lien d&apos;invitation est invalide ou le groupe n&apos;existe plus.
          Vérifie le lien ou demandes-en un nouveau à la personne qui t&apos;invite.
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
