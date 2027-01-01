// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

// Types de notification, partagés par le serveur et l'écran de réglages.

export const TYPES_NOTIFICATION = [
  {
    cle: 'invitations',
    titre: 'Invitations',
    aide: 'Quand on t’invite à un événement ou dans un groupe.',
  },
  {
    cle: 'rappels',
    titre: 'Rappels',
    aide: 'Réponse ou vote attendu, veille d’une sortie, avis à donner après.',
  },
  {
    cle: 'etapes',
    titre: 'Avancée des événements',
    aide: 'Activités à proposer, finalistes, vote ouvert, résultat, annulation.',
  },
  {
    cle: 'organisation',
    titre: 'Événements que j’organise',
    aide: 'Quand tous les invités ont répondu, et bilan du quorum le matin de la date limite.',
  },
] as const

export type TypeNotification = (typeof TYPES_NOTIFICATION)[number]['cle']

export const estTypeNotification = (v: unknown): v is TypeNotification =>
  TYPES_NOTIFICATION.some(t => t.cle === v)

/** Ce que reçoit le service worker (public/app/sw.js). */
export type MessageNotification = {
  titre: string
  corps: string
  /** Page de l'appli ouverte par un appui, sous /app. */
  url: string
  /** Une notification remplace la précédente de même étiquette. */
  etiquette?: string
}
