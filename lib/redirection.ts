// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

/** Destination après connexion quand `next` est absent ou refusé. */
export const DESTINATION_PAR_DEFAUT = '/dashboard'

// Origine fictive qui sert seulement à résoudre la valeur comme le ferait un
// navigateur ; le domaine .invalid est réservé et ne répond jamais.
const ORIGINE_TEST = 'https://iris.invalid'

// Caractères de contrôle C0 et DEL : le navigateur retire tabulations et
// retours à la ligne d'une URL avant de la lire, si bien que « /\t/evil.com »
// devient « //evil.com ».
function contientControle(valeur: string): boolean {
  for (let i = 0; i < valeur.length; i++) {
    const code = valeur.charCodeAt(i)
    if (code < 0x20 || code === 0x7f) return true
  }
  return false
}

/**
 * Destination de retour après connexion (paramètre `next`), limitée à un
 * chemin du site : on ne doit jamais pouvoir faire sortir l'utilisateur vers
 * une autre adresse à partir d'un lien d'IRIS (redirection ouverte).
 *
 * Accepté : un chemin qui commence par un seul « / », avec sa chaîne de
 * requête (« /app/bienvenue?retour=%2Fapp%2Fevenements », « /join/<code> »).
 * Refusé, remplacé par `parDefaut` : valeur vide, sans « / » initial
 * (« .evil.com », « @evil.com » se colleraient à l'origine), commençant par
 * « // » ou « /\ » (adresse sans schéma, vers un autre site), contenant une
 * barre oblique inverse ou un caractère de contrôle, ou portant un schéma
 * (« https:… », « javascript:… »).
 *
 * La valeur rendue est la forme normalisée du chemin, celle qu'on a vérifiée :
 * « /./ » et « /../ » y sont déjà résolus, ce qui empêche « /.//evil.com » de
 * redevenir « //evil.com » une fois chez le navigateur.
 */
export function destinationInterne(
  valeur: string | null | undefined,
  parDefaut: string = DESTINATION_PAR_DEFAUT,
): string {
  if (typeof valeur !== 'string' || valeur === '') return parDefaut
  if (contientControle(valeur) || valeur.includes('\\')) return parDefaut
  if (!valeur.startsWith('/') || valeur.startsWith('//')) return parDefaut

  let url: URL
  try {
    url = new URL(valeur, ORIGINE_TEST)
  } catch {
    return parDefaut
  }
  if (url.origin !== ORIGINE_TEST) return parDefaut

  const chemin = url.pathname + url.search + url.hash
  if (!chemin.startsWith('/') || chemin.startsWith('//')) return parDefaut
  return chemin
}

/** Chemin de l'appli (/app et ce qui est dessous), à distinguer des pages du site. */
export function estCheminAppli(chemin: string): boolean {
  return /^\/app(?:[/?#]|$)/.test(chemin)
}

/**
 * Page de connexion qui correspond à une destination : celle de l'appli pour
 * une page de l'appli, celle du site sinon.
 */
export function pageConnexion(next: string | null | undefined): string {
  return estCheminAppli(destinationInterne(next)) ? '/app/connexion' : '/auth/login'
}

/**
 * Ajoute la destination `next` à un chemin d'authentification (« /auth/callback »,
 * « /auth/login?error=… ») pour qu'elle survive à un aller-retour : lien reçu
 * par email, échec du lien, nouvelle demande.
 *
 * Rien n'est ajouté quand la destination est celle par défaut : l'adresse reste
 * alors exactement celle d'avant. Supabase compare l'adresse de retour d'un
 * email à sa liste de Redirect URLs, et une entrée sans joker (comme
 * http://localhost:3000/auth/callback) refuse la même adresse suivie de
 * « ?next=… » : le lien renverrait vers la Site URL, donc la prod.
 */
export function avecNext(chemin: string, next: string | null | undefined): string {
  const destination = destinationInterne(next)
  if (destination === DESTINATION_PAR_DEFAUT) return chemin
  const separateur = chemin.includes('?') ? '&' : '?'
  return `${chemin}${separateur}next=${encodeURIComponent(destination)}`
}
