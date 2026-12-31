// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

export type Activite = {
  id: string
  name: string
  type: string
  type_parent: string | null
  address: string | null
  address_lat: number | null
  address_lng: number | null
  duration_minutes: number | null
  cost_per_person: number | null
  suggested_by: string
  social_level: number | null
  opening_hours: Horaires | null
  /** Contraintes, telles qu'en base : voir contraintesDepuisBase. */
  [contrainte: string]: unknown
}

export type TypePrefereGroupe = {
  type: string
  avg: number
  count: number
}

export type DonneesActivites = {
  evenement: { id: string; name: string; phase: number; createdBy: string }
  /** Après la clôture des disponibilités, seuls les participants proposent. */
  jeParticipe: boolean
  activites: Activite[]
  typesPreferes: TypePrefereGroupe[]
  nbParticipants: number
  monId: string
  sousTypesConnus: string[]
}

/** Phase pendant laquelle les propositions sont ouvertes. */
export const PHASE_ACTIVITES = 3

/** Durées proposées, en minutes — évite de taper un nombre au clavier. */
export const DUREES = [
  { minutes: 60,  libelle: '1 h' },
  { minutes: 90,  libelle: '1 h 30' },
  { minutes: 120, libelle: '2 h' },
  { minutes: 180, libelle: '3 h' },
  { minutes: 240, libelle: '4 h' },
]

export function formaterDuree(minutes: number | null): string | null {
  if (minutes == null) return null
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `${m} min`
  if (m === 0) return `${h} h`
  return `${h} h ${String(m).padStart(2, '0')}`
}

export function formaterCout(euros: number | null): string | null {
  if (euros == null) return null
  return euros === 0 ? 'Gratuit' : `${euros} € / pers.`
}

export async function chargerActivites(evenementId: string): Promise<DonneesActivites> {
  const reponse = await fetch(`/api/events/${evenementId}/activities`)
  if (!reponse.ok) {
    throw new Error(
      reponse.status === 401 ? 'Ta session a expiré. Reconnecte-toi.'
      : reponse.status === 404 ? 'Cet événement est introuvable.'
      : `Le serveur a répondu ${reponse.status}.`
    )
  }
  const d = await reponse.json()
  return {
    evenement: {
      id: d.event.id,
      name: d.event.name,
      phase: d.event.phase,
      createdBy: d.event.created_by,
    },
    // Absent d'une ancienne réponse du serveur : on suppose « participant ».
    jeParticipe: (d.myParticipation ?? 'participant') === 'participant',
    activites: d.activities ?? [],
    typesPreferes: d.groupTopTypes ?? [],
    nbParticipants: d.participantCount ?? 0,
    // Cette route-ci renvoie explicitement l'identifiant courant, contrairement
    // à celle du détail de l'événement : autant s'en servir.
    monId: d.currentUserId,
    sousTypesConnus: d.knownSubtypeNames ?? [],
  }
}

/** Ce que saisit le formulaire, à l'ajout comme à la modification. */
export type SaisieActivite = {
  nom: string
  type: string
  typeParent: string | null
  adresse: string | null
  lat: number | null
  lng: number | null
  dureeMinutes: number | null
  coutParPersonne: number | null
  ambiance: number
  horaires: Horaires
  contraintesCochees: Set<string>
}

/**
 * Propose une activité, ou modifie la mienne si `activiteId` est donné.
 *
 * La route n'exige que le nom et le type. Les contraintes sont néanmoins
 * toutes émises explicitement : voir contraintesVersBase, certains défauts de
 * la route contredisant le sens de la case correspondante.
 */
export async function enregistrerActivite(
  evenementId: string,
  activite: SaisieActivite,
  activiteId?: string,
): Promise<void> {
  const base = `/api/events/${evenementId}/activities`
  const reponse = await fetch(activiteId ? `${base}/${activiteId}` : base, {
    method: activiteId ? 'PUT' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: activite.nom.trim(),
      type: activite.type.trim(),
      type_parent: activite.typeParent,
      address: activite.adresse,
      address_lat: activite.lat,
      address_lng: activite.lng,
      duration_minutes: activite.dureeMinutes,
      cost_per_person: activite.coutParPersonne,
      social_level: activite.ambiance,
      // Un objet vide vaut « aucune restriction d'horaire » côté moteur.
      opening_hours: Object.keys(activite.horaires).length > 0 ? activite.horaires : null,
      ...contraintesVersBase(activite.contraintesCochees),
    }),
  })

  if (!reponse.ok) {
    const donnees = await reponse.json().catch(() => ({}))
    throw new Error(donnees.error ?? `Enregistrement impossible (${reponse.status}).`)
  }
}

/** Supprime une activité. Le serveur n'autorise que son auteur, phase ouverte. */
export async function supprimerActivite(evenementId: string, activiteId: string): Promise<void> {
  const reponse = await fetch(`/api/events/${evenementId}/activities/${activiteId}`, {
    method: 'DELETE',
  })
  if (!reponse.ok) {
    const donnees = await reponse.json().catch(() => ({}))
    throw new Error(
      reponse.status === 403
        ? 'Tu ne peux retirer que tes propres propositions.'
        : donnees.error ?? `Suppression impossible (${reponse.status}).`
    )
  }
}

// ─── Horaires d'ouverture ────────────────────────────────────────────────────

/** Clés de jour telles que stockées dans opening_hours. */
export const JOURS = [
  { cle: 'lun', libelle: 'Lun' },
  { cle: 'mar', libelle: 'Mar' },
  { cle: 'mer', libelle: 'Mer' },
  { cle: 'jeu', libelle: 'Jeu' },
  { cle: 'ven', libelle: 'Ven' },
  { cle: 'sam', libelle: 'Sam' },
  { cle: 'dim', libelle: 'Dim' },
]

/** break_start et break_end : coupure entre deux services, saisie sur le site. */
export type Horaires = Record<string, { open: string; close: string; break_start?: string; break_end?: string }>

/**
 * Un objet vide signifie « ouvert sans restriction » : le moteur ne filtre
 * alors sur aucun horaire. Ne déclarer les jours que lorsqu'ils comptent.
 */
export const HORAIRES_LIBRES: Horaires = {}

// ─── Contraintes de l'activité ───────────────────────────────────────────────

/**
 * Caractéristiques d'une activité susceptibles d'exclure quelqu'un.
 *
 * Chaque case pose la question du côté du problème — « comporte des
 * escaliers », « pas d'option vegan » — parce que c'est ainsi qu'on y pense en
 * remplissant le formulaire. Mais la base, elle, stocke souvent l'inverse :
 * gluten_ok vaut true quand une option sans gluten existe. `cocheDonne` porte
 * cette traduction en un seul endroit plutôt que de la disperser dans l'écran,
 * où une inversion oubliée exclurait silencieusement les mauvaises personnes.
 */
export type ContrainteActivite = {
  champ: string
  libelle: string
  categorie: string
  cocheDonne: boolean
}

export const CONTRAINTES_ACTIVITE: ContrainteActivite[] = [
  { champ: 'no_stairs',        libelle: 'Escaliers, non accessible PMR',   categorie: 'Mobilité',       cocheDonne: false },
  { champ: 'is_intense',       libelle: 'Effort physique intense',         categorie: 'Mobilité',       cocheDonne: true  },
  { champ: 'is_high_altitude', libelle: 'En hauteur, vertige',             categorie: 'Mobilité',       cocheDonne: true  },
  { champ: 'is_aquatic',       libelle: 'Activité aquatique',              categorie: 'Mobilité',       cocheDonne: true  },

  { champ: 'pets_allowed',     libelle: "Animaux d'assistance refusés",    categorie: 'Accompagnement', cocheDonne: false },
  { champ: 'has_pets',         libelle: 'Animaux présents sur place',      categorie: 'Accompagnement', cocheDonne: true  },
  { champ: 'kid_ok',           libelle: 'Non adapté aux enfants',          categorie: 'Accompagnement', cocheDonne: false },

  { champ: 'gluten_ok',        libelle: "Pas d'option sans gluten",        categorie: 'Alimentaire',    cocheDonne: false },
  { champ: 'seafood_ok',       libelle: 'Fruits de mer inévitables',       categorie: 'Alimentaire',    cocheDonne: false },
  { champ: 'halal_ok',         libelle: 'Pas de viande confessionnelle',   categorie: 'Alimentaire',    cocheDonne: false },
  { champ: 'alcohol_free',     libelle: 'Alcool servi, ambiance bar',      categorie: 'Alimentaire',    cocheDonne: false },
  { champ: 'pregnancy_ok',     libelle: 'Déconseillé pendant la grossesse', categorie: 'Alimentaire',   cocheDonne: false },
  { champ: 'vegan_ok',         libelle: "Pas d'option vegan",              categorie: 'Alimentaire',    cocheDonne: false },
  { champ: 'nut_ok',           libelle: 'Présence de noix',                categorie: 'Alimentaire',    cocheDonne: false },
  { champ: 'diab_ok',          libelle: "Pas d'option régime médical",     categorie: 'Alimentaire',    cocheDonne: false },

  { champ: 'is_loud',          libelle: 'Lieu bruyant',                    categorie: 'Environnement',  cocheDonne: true  },
  { champ: 'has_strobe',       libelle: 'Effets stroboscopiques',          categorie: 'Environnement',  cocheDonne: true  },
  { champ: 'smoke_free',       libelle: 'Tabac toléré sur place',          categorie: 'Environnement',  cocheDonne: false },
]

export const CATEGORIES_ACTIVITE = ['Mobilité', 'Accompagnement', 'Alimentaire', 'Environnement']

/** Ambiance sociale de l'activité, même échelle que celle du profil. */
export const AMBIANCES = [
  { valeur: 1, libelle: 'Calme' },
  { valeur: 2, libelle: 'Cosy' },
  { valeur: 3, libelle: 'Équilibré' },
  { valeur: 4, libelle: 'Vivant' },
  { valeur: 5, libelle: 'Festif' },
]

/**
 * Traduit les cases cochées en valeurs de base.
 *
 * Toutes les contraintes sont émises, cochées ou non : les valeurs par défaut
 * de la route contredisent parfois le sens de la case — pets_allowed et
 * halal_ok y valent false alors qu'une case décochée signifie « admis » et
 * « disponible ». Être explicite évite de dépendre de ces défauts.
 */
export function contraintesVersBase(cochees: Set<string>): Record<string, boolean> {
  return Object.fromEntries(
    CONTRAINTES_ACTIVITE.map(c => [
      c.champ,
      cochees.has(c.champ) ? c.cocheDonne : !c.cocheDonne,
    ])
  )
}

/** Cases à cocher d'après une activité enregistrée : l'inverse de contraintesVersBase. */
export function contraintesDepuisBase(activite: Activite): Set<string> {
  return new Set(
    CONTRAINTES_ACTIVITE.filter(c => activite[c.champ] === c.cocheDonne).map(c => c.champ)
  )
}

// ─── Sous-types ──────────────────────────────────────────────────────────────

export type SousType = {
  name: string
  parentType: string
  /** Vrai si ce sous-type figure déjà dans le profil de l'utilisateur. */
  isLocal: boolean
}

/**
 * Met un nom de type en forme : espaces réduits, initiale de chaque mot en
 * majuscule. Reprise à l'identique de la page web, et appliquée par la route
 * de profil : sans elle, « laser game » et « Laser Game » coexisteraient comme
 * deux sous-types distincts.
 */
export function normaliserNomType(nom: string): string {
  return nom
    .trim()
    .split(/\s+/)
    .map(mot => mot.charAt(0).toUpperCase() + mot.slice(1).toLowerCase())
    .join(' ')
}

/** Sous-types déjà connus pour un type parent donné. */
export async function listerSousTypes(parent: string, recherche = ''): Promise<SousType[]> {
  const url = `/api/activity-subtypes?parent=${encodeURIComponent(parent)}`
    + (recherche ? `&q=${encodeURIComponent(recherche)}` : '')
  const reponse = await fetch(url)
  if (!reponse.ok) throw new Error('Sous-types indisponibles')
  const d = await reponse.json()
  return d.subtypes ?? []
}

/**
 * Résout ce qui part en base à partir du parent choisi et d'un éventuel
 * sous-type.
 *
 * Un sous-type devient le type de l'activité, le parent passant dans
 * type_parent. Sans sous-type, le parent est le type et type_parent reste nul.
 */
export function resoudreType(
  parent: string,
  sousType: string,
): { type: string; typeParent: string | null } {
  const nom = normaliserNomType(sousType)
  return nom
    ? { type: nom, typeParent: parent }
    : { type: parent, typeParent: null }
}
