// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

'use client'

import { useSyncExternalStore } from 'react'
import { CLE_THEME, COULEUR_BARRE, type Theme } from './theme-script'

export type { Theme }

/**
 * Thème de l'appli : sombre par défaut, clair sur demande (onglet Plus).
 *
 * L'attribut data-theme du conteneur .iris-app fait foi : il survit aux
 * navigations, le layout restant en place. Le choix est gardé dans le
 * stockage du téléphone et reposé dès le chargement par SCRIPT_THEME
 * (theme-script.ts), avant le premier affichage.
 */

const abonnes = new Set<() => void>()

function themeAffiche(): Theme {
  return document.querySelector('.iris-app')?.getAttribute('data-theme') === 'light' ? 'light' : 'dark'
}

export function choisirTheme(theme: Theme) {
  const racine = document.querySelector('.iris-app')
  if (theme === 'light') racine?.setAttribute('data-theme', 'light')
  else racine?.removeAttribute('data-theme')
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', COULEUR_BARRE[theme])
  try {
    if (theme === 'light') localStorage.setItem(CLE_THEME, 'light')
    else localStorage.removeItem(CLE_THEME)
  } catch {
    // Stockage refusé (navigation privée) : le thème vaut pour cette visite.
  }
  abonnes.forEach(f => f())
}

function sAbonner(f: () => void) {
  abonnes.add(f)
  return () => { abonnes.delete(f) }
}

/** Thème réellement affiché ; « sombre » côté serveur, comme le défaut. */
export function useTheme(): Theme {
  return useSyncExternalStore(sAbonner, themeAffiche, () => 'dark')
}
