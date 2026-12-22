// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import JeuCartes from '../../_components/JeuCartes'

// Jeu de cartes du Question Engine. ?origine=premier_lancement depuis l'accueil
// d'un nouveau compte (étape 6) ; sinon « Affiner mes préférences ».
export default async function AffinerPage({
  searchParams,
}: {
  searchParams: Promise<{ origine?: string }>
}) {
  const { origine } = await searchParams
  return <JeuCartes origine={origine === 'premier_lancement' ? 'premier_lancement' : 'affiner'} />
}
