// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

/**
 * Partie du thème lue par le layout, composant serveur : sans « use client »,
 * sans quoi le layout recevrait une référence au lieu du texte du script.
 * Le reste est dans theme.ts.
 */

export type Theme = 'dark' | 'light'

export const CLE_THEME = 'iris-theme'
/** Barre d'état du téléphone : la couleur de fond de chaque thème (--app-bg). */
export const COULEUR_BARRE: Record<Theme, string> = { dark: '#0B0714', light: '#FAF8FF' }

/**
 * Script lancé dans le HTML même, juste après l'ouverture de .iris-app :
 * rien de React n'est encore chargé. Doit rester autonome. Il repose le thème
 * clair avant le premier affichage, pour éviter un éclair sombre.
 */
export const SCRIPT_THEME = `try{if(localStorage.getItem('${CLE_THEME}')==='light'){var r=document.currentScript&&document.currentScript.parentElement;if(r)r.setAttribute('data-theme','light');var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content','${COULEUR_BARRE.light}')}}catch(e){}`
