// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { destinationInterne } from '@/lib/redirection'
import Connexion from './Connexion'

/**
 * Connexion dans l'appli (/app/connexion).
 *
 * Dans la portée du manifeste : une appli installée l'affiche chez elle, sans
 * barre d'adresse, là où la page du site (/auth/login) s'ouvrait comme une
 * page extérieure. Ouverte sans session (voir proxy.ts), qui y envoie toute
 * page de l'appli demandée sans connexion, comme le lien d'invitation.
 */
export default async function ConnexionPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>
}) {
  const { next: demande, error } = await searchParams
  // Chemin interne seulement, comme sur le site : jamais vers une autre adresse.
  const next = destinationInterne(demande, '/app')

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (user) redirect(next)

  return <Connexion next={next} lienEchoue={error === 'auth_failed'} />
}
