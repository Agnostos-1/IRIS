// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import PremiersPas from '../_components/PremiersPas'

/**
 * Premier lancement : faits, jeu de cartes, récapitulatif. `?retour=` indique
 * la page où revenir ensuite (par exemple l'événement d'où vient l'invité) ;
 * seul un chemin de l'appli est accepté, jamais une adresse extérieure.
 */
const CHEMIN_APPLI = /^\/app(\/[A-Za-z0-9_\-/]*)?$/

export default async function BienvenuePage({
  searchParams,
}: {
  searchParams: Promise<{ retour?: string | string[] }>
}) {
  const { retour } = await searchParams
  const sur = typeof retour === 'string' && CHEMIN_APPLI.test(retour) && !retour.startsWith('/app/bienvenue')
    ? retour
    : '/app/evenements'
  return <PremiersPas retour={sur} />
}
