// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

// Appels de l'appli pour les groupes (routes /api/groups/mine et /api/groups/[id]).

import type { DetailGroupe, ResumeGroupe } from '@/lib/groupes'

export type { DetailGroupe, EvenementDuGroupe, ResumeGroupe } from '@/lib/groupes'

function erreurReseau(statut: number, introuvable = 'Ce groupe est introuvable.'): Error {
  return new Error(
    statut === 401 ? 'Ta session a expiré. Reconnecte-toi.'
    : statut === 404 ? introuvable
    : `Le serveur a répondu ${statut}.`
  )
}

export async function chargerGroupes(): Promise<ResumeGroupe[]> {
  const reponse = await fetch('/api/groups/mine')
  if (!reponse.ok) throw erreurReseau(reponse.status)
  const donnees = await reponse.json()
  return donnees.groups ?? []
}

export async function chargerGroupe(id: string): Promise<DetailGroupe> {
  const reponse = await fetch(`/api/groups/${encodeURIComponent(id)}`)
  if (!reponse.ok) throw erreurReseau(reponse.status)
  return reponse.json()
}

/** Accepte l'invitation à un groupe où l'on m'a invité. */
export async function accepterInvitation(id: string): Promise<void> {
  const reponse = await fetch(`/api/groups/${encodeURIComponent(id)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'accepter' }),
  })
  if (!reponse.ok) throw erreurReseau(reponse.status)
}

/** Rejoint un groupe par son code d'invitation ; renvoie l'identifiant du groupe. */
export async function rejoindreParCode(code: string): Promise<string> {
  const reponse = await fetch(`/api/groups/join/${encodeURIComponent(code)}`, { method: 'POST' })
  const donnees = await reponse.json().catch(() => ({}))
  if (!reponse.ok) throw erreurReseau(reponse.status, 'Ce lien d\u2019invitation n\u2019est plus valable.')
  return donnees.groupId as string
}

/** Coefficient à deux décimales, à la française (1,03). */
export function formaterCoefficient(v: number): string {
  return v.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export type Repreneur = { id: string; displayName: string }

/** Pour le propriétaire : les membres actifs à qui confier le groupe. */
export async function chargerRepreneurs(id: string): Promise<Repreneur[]> {
  const reponse = await fetch(`/api/groups/${encodeURIComponent(id)}/sortie`)
  if (!reponse.ok) throw erreurReseau(reponse.status)
  const donnees = await reponse.json()
  return donnees.repreneurs ?? []
}

async function sortie(id: string, corps: Record<string, unknown>): Promise<void> {
  const reponse = await fetch(`/api/groups/${encodeURIComponent(id)}/sortie`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corps),
  })
  if (!reponse.ok) {
    const donnees = await reponse.json().catch(() => ({}))
    throw new Error(donnees.error ?? erreurReseau(reponse.status).message)
  }
}

/** Quitter un groupe (ou refuser l'invitation) ; le propriétaire nomme un repreneur. */
export function quitterGroupe(id: string, repreneur?: string): Promise<void> {
  return sortie(id, { action: 'quitter', repreneur: repreneur ?? null })
}

/** Supprimer un groupe (archivé : ses événements restent). */
export function supprimerGroupe(id: string): Promise<void> {
  return sortie(id, { action: 'supprimer' })
}
