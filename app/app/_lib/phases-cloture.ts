// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import type { Creneau } from './evenement'

/**
 * Avancement des phases.
 *
 * Chaque transition passe par sa propre route : 2 vers 3 par close-phase,
 * 3 vers 4 par un PATCH sur les activités, 4 vers 5 depuis l'écran des
 * scénarios (voir scenarios.ts). Les suivantes dépendent des écrans de Pareto
 * et de vote, absents de l'application pour l'instant.
 * Toutes sont réservées à l'organisateur, le serveur le vérifiant.
 */

// « none » est la seule façon de clôturer sans rattacher : le serveur lit un
// groupAction absent comme « pas encore décidé » et redemande, sans fin.
export type RattachementGroupe =
  | { type: 'existing'; groupId: string }
  | { type: 'new'; groupName: string }
  | { type: 'none' }

/** Ce que la clôture des disponibilités peut demander avant d'aboutir. */
export type ResultatCloture =
  | { nom: 'fait' }
  | { nom: 'confirmation'; manquants: number; total: number }
  | { nom: 'rattachement'; extras: { id: string; displayName: string }[]; groupes: { id: string; name: string }[] }

/**
 * Clôture la phase Disponibilités et verrouille la date retenue.
 *
 * Deux interruptions possibles, et ce ne sont pas des erreurs :
 *  — tout le monde n'a pas répondu : le serveur demande confirmation plutôt
 *    que de bloquer, la clôture hâtive étant la cause la plus fréquente
 *    d'événements coincés ;
 *  — des personnes ont répondu sans appartenir à un groupe : il faut dire
 *    quoi en faire, l'historique d'équité se calculant par groupe.
 */
export async function cloturerDisponibilites(
  evenementId: string,
  creneau: Creneau,
  options: { forcer?: boolean; rattachement?: RattachementGroupe | null } = {},
): Promise<ResultatCloture> {
  const reponse = await fetch(`/api/events/${evenementId}/close-phase`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      selectedDate: {
        label: creneau.label,
        date: creneau.date,
        startTime: creneau.startTime,
        endTime: creneau.endTime,
        window: minutesEntre(creneau.startTime, creneau.endTime),
      },
      force: options.forcer ?? false,
      groupAction: options.rattachement ?? null,
    }),
  })

  const donnees = await reponse.json().catch(() => ({}))

  if (!reponse.ok) {
    throw new Error(
      reponse.status === 403 ? "Seul l'organisateur peut clôturer cette phase."
      : donnees.error ?? `Clôture impossible (${reponse.status}).`
    )
  }

  if (donnees.needsConfirmation) {
    return { nom: 'confirmation', manquants: donnees.missingCount, total: donnees.totalCount }
  }
  if (donnees.needsGroupAssignment) {
    return {
      nom: 'rattachement',
      extras: donnees.extras ?? [],
      groupes: donnees.ownedGroups ?? [],
    }
  }
  return verifierAbouti(donnees)
}

/** Ce que la clôture des activités peut demander avant d'aboutir. */
export type ResultatClotureActivites =
  | { nom: 'fait' }
  | { nom: 'profils'; incomplets: { id: string; displayName: string }[] }

/**
 * Clôture la phase Activités. Exige que la précédente le soit déjà.
 *
 * Une interruption possible, qui n'est pas une erreur : des participants ayant
 * répondu n'ont pas terminé leur profil. Leurs préférences par défaut, neutres,
 * fausseraient le calcul sans que personne le sache ; le serveur répond donc
 * 200 en demandant confirmation, sans rien clôturer.
 */
export async function cloturerActivites(
  evenementId: string,
  options: { forcer?: boolean } = {},
): Promise<ResultatClotureActivites> {
  const reponse = await fetch(`/api/events/${evenementId}/activities`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'close_phase2', force: options.forcer ?? false }),
  })

  const donnees = await reponse.json().catch(() => ({}))

  if (!reponse.ok) {
    throw new Error(
      reponse.status === 403 ? "Seul l'organisateur peut clôturer cette phase."
      : donnees.error ?? `Clôture impossible (${reponse.status}).`
    )
  }

  if (donnees.needsProfileConfirmation) {
    return { nom: 'profils', incomplets: donnees.incompleteProfiles ?? [] }
  }
  return verifierAbouti(donnees)
}

/**
 * Ces routes répondent 200 aussi bien pour « c'est fait » que pour « il faut
 * d'abord confirmer ». Une réponse 200 sans indicateur connu et sans ok n'est
 * donc pas un succès : la traiter comme tel laisserait l'écran attendre une
 * avancée qui n'a pas eu lieu.
 */
function verifierAbouti(donnees: { ok?: boolean }): { nom: 'fait' } {
  if (donnees.ok !== true) {
    throw new Error('Réponse inattendue du serveur : la phase n\u2019a pas été clôturée.')
  }
  return { nom: 'fait' }
}

function minutesEntre(debut: string, fin: string): number {
  const [hd, md] = debut.split(':').map(Number)
  const [hf, mf] = fin.split(':').map(Number)
  return (hf * 60 + mf) - (hd * 60 + md)
}
