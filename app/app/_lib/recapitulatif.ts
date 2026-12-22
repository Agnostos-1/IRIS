// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import { useCallback, useEffect, useState } from 'react'
import type { Ligne, NiveauCarte } from '@/lib/question-engine/recapitulatif'
import type { EtatParcours, EtatRecapitulatif } from '@/lib/question-engine/stockage'
import type { Critere } from '@/lib/question-engine/types'
import { LIBELLES_CRITERES, NIVEAUX_SOCIAUX, TYPES_ACTIVITE_PAR_DEFAUT } from './profil'

/**
 * Récapitulatif de fin de partie côté appli : lecture des changements
 * proposés, cases cochées, envoi des lignes gardées.
 *
 * Le serveur recalcule tout à l'envoi. On lui renvoie la valeur affichée de
 * chaque ligne gardée : si le profil a changé entre-temps, il refuse, et l'on
 * recharge le récapitulatif plutôt que d'écrire une valeur jamais vue.
 */

export type StatutRecap = 'chargement' | 'pret' | 'erreur' | 'envoi'

export function useRecapitulatif(
  parcoursId: string | null,
  avantLecture: () => Promise<void>,
  surValide: (e: EtatParcours, gardes: number) => void,
) {
  const [statut, setStatut] = useState<StatutRecap>('chargement')
  const [donnees, setDonnees] = useState<EtatRecapitulatif | null>(null)
  const [coches, setCoches] = useState<Set<string>>(new Set())
  const [message, setMessage] = useState<string | null>(null)

  // Aucun changement d'état avant la première attente : appelée depuis un effet.
  const charger = useCallback(async (avis?: string) => {
    if (!parcoursId) return
    try {
      // Les dernières réponses doivent être arrivées avant de calculer.
      await avantLecture()
      const res = await fetch(`/api/question-engine/${parcoursId}`, { cache: 'no-store' })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.recapitulatif) {
        setMessage(res.status === 401 ? 'Ta session a expiré. Reconnecte-toi.' : String(json?.error ?? 'Le récapitulatif n\u2019a pas pu être calculé.'))
        setStatut('erreur'); return
      }
      const d = json as EtatRecapitulatif
      setDonnees(d)
      // Tout est coché au départ : la personne retire ce qu'elle ne veut pas garder.
      setCoches(new Set(d.recapitulatif.lignes.map(l => l.cle)))
      setMessage(avis ?? null)
      setStatut('pret')
    } catch {
      setMessage('Pas de connexion. Vérifie ton réseau et réessaie.')
      setStatut('erreur')
    }
  }, [parcoursId, avantLecture])

  // Les mises à jour d'état suivent toutes l'attente du réseau (même règle que l'écran Profil).
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void charger() }, [charger])

  const recharger = useCallback(() => { setStatut('chargement'); void charger() }, [charger])

  const basculer = useCallback((cle: string) => {
    setCoches(avant => {
      const apres = new Set(avant)
      if (apres.has(cle)) apres.delete(cle); else apres.add(cle)
      return apres
    })
  }, [])

  const toutBasculer = useCallback((tout: boolean) => {
    setCoches(tout && donnees ? new Set(donnees.recapitulatif.lignes.map(l => l.cle)) : new Set())
  }, [donnees])

  /** Envoie les lignes cochées ; aucune ligne = ne rien changer. */
  const valider = useCallback(async () => {
    if (!parcoursId || !donnees) return
    setStatut('envoi')
    const acceptes = Object.fromEntries(donnees.recapitulatif.lignes.filter(l => coches.has(l.cle)).map(l => [l.cle, l.apres]))
    try {
      const res = await fetch(`/api/question-engine/${parcoursId}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'appliquer', acceptes }),
      })
      const json = await res.json().catch(() => null)
      if (res.ok && json?.parcours) { surValide(json as EtatParcours, Object.keys(acceptes).length); return }
      if (json?.code === 'recapitulatif_change' || json?.code === 'profil_occupe') {
        setStatut('chargement')
        await charger('Ton profil a changé entre-temps : voici le récapitulatif à jour.')
        return
      }
      if (json?.code === 'deja_applique') {
        // Validé depuis un autre appareil : la partie est close.
        await charger('Ce récapitulatif a déjà été validé.')
        return
      }
      setMessage(res.status === 401 ? 'Ta session a expiré. Reconnecte-toi.' : 'L\u2019enregistrement a échoué. Réessaie dans un instant.')
      setStatut('pret')
    } catch {
      setMessage('Pas de connexion : rien n\u2019a été enregistré. Réessaie dans un instant.')
      setStatut('pret')
    }
  }, [parcoursId, donnees, coches, charger, surValide])

  return { statut, donnees, coches, message, basculer, toutBasculer, valider, recharger, effacerMessage: () => setMessage(null) }
}

// ─── Textes ──────────────────────────────────────────────────────────────────

export const LIBELLE_CARTE: Record<NiveauCarte, string> = {
  non: 'Pas pour moi', bof: 'Bof', oui: 'Ça me tente', adore: 'J\u2019adore',
}

export function libelleType(cle: string): string {
  return TYPES_ACTIVITE_PAR_DEFAUT.find(t => t.cle === cle)?.libelle ?? cle
}

export function libelleAmbiance(niveau: number | null): string {
  return NIVEAUX_SOCIAUX.find(n => n.valeur === (niveau ?? 3))?.libelle ?? String(niveau)
}

export function libelleCritere(c: Critere): string {
  return LIBELLES_CRITERES[c] ?? c
}

/** Sujet de la phrase d'explication de chaque critère. */
const SUJETS: Record<Critere, string> = {
  activity: 'Le type d\u2019activité', schedule: 'Les horaires', distance: 'Le trajet', budget: 'Le prix', social: 'L\u2019ambiance',
}

/** Explications des poids qui bougent d'au moins 3 points, les plus nets d'abord (3 au plus). */
export function phrasesPoids(ligne: Extract<Ligne, { genre: 'poids' }>): string[] {
  return (Object.keys(ligne.apres) as Critere[])
    .map(c => ({ c, d: ligne.apres[c] - ligne.avant[c] }))
    .filter(x => Math.abs(x.d) >= 3)
    .sort((a, b) => Math.abs(b.d) - Math.abs(a.d))
    .slice(0, 3)
    .map(({ c, d }) => {
      const pluriel = c === 'schedule'
      return `${SUJETS[c]} compte${pluriel ? 'nt' : ''} ${d > 0 ? 'davantage' : 'moins'} pour toi.`
    })
}

/** Les mêmes niveaux, dits après une sortie (retour après l'événement). */
export const LIBELLE_RETOUR: Record<NiveauCarte, string> = {
  non: 'Pas aimé', bof: 'Bof', oui: 'Bien', adore: 'Génial',
}

export function motifNote(ligne: Extract<Ligne, { genre: 'note' }>, retour = false): string {
  if (retour && ligne.carte) return `Ton avis après la sortie : « ${LIBELLE_RETOUR[ligne.carte]} »`
  return ligne.carte ? `Tu as répondu « ${LIBELLE_CARTE[ligne.carte]} »` : 'D\u2019après tes choix entre deux sorties'
}
