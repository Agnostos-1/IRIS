// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

export type Personne = { id: string; displayName: string }

export type Groupe = {
  id: string
  name: string
  description: string | null
  owner: boolean
  /** Les autres membres, actifs ou invités. */
  membres: Personne[]
}

/** Créneau proposé, dans la forme attendue par POST /api/events. */
export type Creneau = {
  date: string       // AAAA-MM-JJ
  label: string      // « Lun. 3 août »
  startTime: string  // HH:MM
  endTime: string    // HH:MM
}

export const HEURE_DEBUT_DEFAUT = '10:00'
export const HEURE_FIN_DEFAUT   = '18:00'

/**
 * Libellé lisible d'une date. Reprend exactement la mise en forme de la page
 * de création du web : midi est forcé pour éviter qu'un fuseau négatif ne
 * fasse basculer la date à la veille.
 */
export function formaterLibelleDate(date: string): string {
  const d = new Date(date + 'T12:00:00')
  if (Number.isNaN(d.getTime())) return date
  return d
    .toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'long' })
    .replace(/^\w/, c => c.toUpperCase())
}

export function aujourdhui(): string {
  return new Date().toISOString().split('T')[0]
}

/** Durée du créneau en minutes, comme la calcule la page du web. */
export function fenetreMinutes(debut: string, fin: string): number {
  const [hd, md] = debut.split(':').map(Number)
  const [hf, mf] = fin.split(':').map(Number)
  return (hf * 60 + mf) - (hd * 60 + md)
}

/**
 * Liste les groupes où je peux créer un événement : ceux que je possède et
 * ceux où je suis actif (pas ceux où l'on m'a seulement invité).
 *
 * Passe par /api/groups/mine, la liste de l'onglet Groupes : GET /api/groups,
 * utilisée par le site, renvoie aussi le détail de chaque membre, dont
 * l'appli n'a pas besoin.
 */
export async function listerGroupes(): Promise<{ groupes: Groupe[]; moi: string }> {
  const reponse = await fetch('/api/groups/mine?membres=1')
  if (!reponse.ok) {
    throw new Error(
      reponse.status === 401
        ? 'Ta session a expiré. Reconnecte-toi.'
        : `Impossible de charger tes groupes (${reponse.status}).`
    )
  }
  const donnees: {
    groups?: { id: string; name: string; description: string | null; isOwner: boolean; myStatus: string }[]
    membres?: Record<string, Personne[]>
    moi: string
  } = await reponse.json()

  return {
    moi: donnees.moi,
    groupes: (donnees.groups ?? [])
      .filter(g => g.myStatus === 'active')
      .map(g => ({
        id: g.id, name: g.name, description: g.description, owner: g.isOwner,
        membres: donnees.membres?.[g.id] ?? [],
      })),
  }
}

/** Personnes des groupes choisis, chacune une seule fois même si elle est dans plusieurs. */
export function personnesDe(groupes: Groupe[], groupeIds: string[]): Personne[] {
  const vues = new Map<string, Personne>()
  for (const g of groupes) if (groupeIds.includes(g.id)) for (const p of g.membres) vues.set(p.id, p)
  return [...vues.values()].sort((a, b) => a.displayName.localeCompare(b.displayName, 'fr'))
}

// ── Reprendre un événement passé ─────────────────────────────────────────────

export type EvenementAReprendre = {
  id: string
  name: string
  groupName: string | null
  dateLabel: string | null
}

/** Événements auxquels j'ai eu accès, les plus récents d'abord (30 au plus). */
export async function chercherEvenements(texte: string): Promise<EvenementAReprendre[]> {
  const reponse = await fetch(`/api/events/mine?q=${encodeURIComponent(texte.trim())}`)
  if (!reponse.ok) throw new Error(`Impossible de charger tes événements (${reponse.status}).`)
  return (await reponse.json()).events ?? []
}

/** Ce que l'appli reprend d'un événement : tout sauf les dates et les invités hors groupe. */
export type ModeleEvenement = {
  name: string
  description: string | null
  groupIds: string[]
  location: string | null
  locationMode: ModeLieu | null
  openInvite: boolean | null
  /** Null si chacun payait sa part, ou si le montant m'est masqué. */
  budgetGlobal: number | null
  budgetOverrunPct: number | null
  budgetVisible: boolean | null
  quorum: number | null
  activityCount: number
}

export async function chargerModele(id: string): Promise<ModeleEvenement> {
  const reponse = await fetch(`/api/events/${encodeURIComponent(id)}/duplicate-source`)
  const donnees = await reponse.json().catch(() => ({}))
  if (!reponse.ok) throw new Error(donnees.error ?? `Reprise impossible (${reponse.status}).`)
  return donnees
}

/**
 * Crée un événement et renvoie son identifiant.
 *
 * La route n'exige que trois choses : un nom, au moins un groupe et au moins
 * une date. Tout le reste est facultatif.
 */
export async function creerEvenement(params: {
  nom: string
  groupeIds: string[]
  creneaux: Creneau[]
  description?: string
  lieu?: string
  modeLieu?: 'zone' | 'hub'
  /** Les participants peuvent eux aussi partager le lien d'invitation. */
  invitationOuverte?: boolean
  /**
   * Personnes conviées, organisateur compris, quand on en écarte certaines.
   * Null : tous les membres des groupes, y compris ceux qui les rejoindront.
   */
  personnesConviees?: string[] | null
  /** Date limite de réponse, AAAA-MM-JJ. */
  echeance?: string | null
  /** Demande une date limite (lib/iris/quorum.ts). */
  quorum?: number | null
  /** Événement repris : ses activités sont copiées dans le nouveau. */
  sourceId?: string | null
  /**
   * L'organisateur paie pour tout le groupe : montant total en euros,
   * dépassement toléré (fraction, 0,1 pour 10 %), montant visible ou non des
   * participants. Absent : chacun paie sa part. Choix figé après la création.
   */
  budgetGlobal?: { montant: number; depassement: number; visible: boolean } | null
}): Promise<string> {
  const reponse = await fetch('/api/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name:        params.nom.trim(),
      description: params.description?.trim() || null,
      groupIds:    params.groupeIds,
      location:    params.lieu?.trim() || null,
      locationMode: params.modeLieu ?? 'zone',
      // Pas d'invitation par adresse dans l'appli : le lien et le QR code,
      // proposés dès la création, s'en chargent.
      extraEmails: [],
      openInvite:       params.invitationOuverte ?? false,
      invitedMemberIds: params.personnesConviees ?? null,
      sourceEventId:    params.sourceId ?? null,
      deadline:         params.echeance ?? null,
      quorum:           params.quorum ?? null,
      origine:          'appli',
      budgetGlobal:     params.budgetGlobal?.montant ?? null,
      budgetOverrunPct: params.budgetGlobal?.depassement ?? 0,
      budgetVisible:    params.budgetGlobal?.visible ?? true,
      proposedDates: params.creneaux.map(c => ({
        label:     c.label,
        date:      c.date,
        startTime: c.startTime,
        endTime:   c.endTime,
        window:    fenetreMinutes(c.startTime, c.endTime),
      })),
    }),
  })

  const donnees = await reponse.json().catch(() => ({}))
  if (!reponse.ok) {
    throw new Error(donnees.error ?? `Création impossible (${reponse.status}).`)
  }
  return donnees.id as string
}

/** Valeur proposée quand on active le quorum, comme sur le site. */
export const QUORUM_DEFAUT = 4

/** Nombre maximal de dates proposées, comme sur le web. */
export const MAX_CRENEAUX = 5

/** Mode de localisation : zone de recherche ou point de rendez-vous fixe. */
export const MODES_LIEU = [
  {
    valeur: 'zone' as const,
    libelle: 'Zone de recherche',
    aide: 'Le moteur cherche des activités dans cette zone.',
    exemple: 'Ex : Paris centre, Lyon 2ème…',
  },
  {
    valeur: 'hub' as const,
    libelle: 'Lieu fixe',
    aide: 'Point de rendez-vous autour duquel les activités sont proposées.',
    exemple: 'Ex : Siège social, Domicile de Marie…',
  },
]

export type ModeLieu = 'zone' | 'hub'

/** Crée un groupe et renvoie son identifiant. */
export async function creerGroupe(params: {
  nom: string
  description?: string
  emails?: string[]
}): Promise<string> {
  const reponse = await fetch('/api/groups', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: params.nom.trim(),
      description: params.description?.trim() || null,
      emails: params.emails ?? [],
    }),
  })
  const donnees = await reponse.json().catch(() => ({}))
  if (!reponse.ok) {
    throw new Error(donnees.error ?? `Création du groupe impossible (${reponse.status}).`)
  }
  return donnees.id as string
}
