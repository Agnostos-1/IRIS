// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { VERSION_BANQUE } from '@/lib/question-engine/banque'
import type { ProfilDepart } from '@/lib/question-engine/modele'
import { estDepartage, prochaineQuestion, questionDe, type Presentation } from '@/lib/question-engine/parcours'
import type { EtatParcours, Origine } from '@/lib/question-engine/stockage'
import type { Etape, Reponse, ReponseCarte, ReponsePaire } from '@/lib/question-engine/types'

/**
 * Déroulé du jeu de cartes côté appli.
 *
 * L'appli calcule elle-même la question suivante (même code que le serveur,
 * à partir du profil de départ et des réponses) : la carte suivante s'affiche
 * sans attendre le réseau. Les réponses partent dans une file, une à une, dans
 * l'ordre. Le serveur reste la référence : après chaque envoi, on compare ses
 * réponses enregistrées à celles attendues ; au moindre écart (réseau coupé,
 * autre appareil, questions mises à jour), on reprend son état.
 */

export type Statut = 'chargement' | 'pret' | 'erreur'

interface Operation {
  corps: { action: 'repondre'; question: string; reponse: string } | { action: 'annuler' }
  /** Réponses que le serveur doit avoir après cette opération. */
  attendu: Reponse[]
  generation: number
}

const memes = (a: Reponse[], b: Reponse[]) =>
  a.length === b.length && a.every((r, i) => r.question === b[i].question && r.reponse === b[i].reponse)

async function appeler(url: string, corps?: unknown): Promise<{ ok: boolean; statut: number; json: Record<string, unknown> | null }> {
  // Une coupure réseau fait échouer fetch : un seul nouvel essai, un peu plus tard.
  for (let essai = 0; ; essai++) {
    try {
      const res = await fetch(url, corps === undefined ? { cache: 'no-store' } : {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps),
        // L'envoi aboutit même si l'on quitte l'écran juste après avoir répondu.
        keepalive: true,
      })
      return { ok: res.ok, statut: res.status, json: await res.json().catch(() => null) }
    } catch (e) {
      if (essai >= 1) throw e
      await new Promise(r => setTimeout(r, 800))
    }
  }
}

export function useParcours(origine: Origine) {
  const [statut, setStatut] = useState<Statut>('chargement')
  const [erreur, setErreur] = useState<string | null>(null)
  const [parcoursId, setParcoursId] = useState<string | null>(null)
  const [depart, setDepart] = useState<ProfilDepart | null>(null)
  const [reponses, setReponses] = useState<Reponse[]>([])
  const [perime, setPerime] = useState(false)
  const [termine, setTermine] = useState(false)
  // Nombre de réponses déjà enregistrées quand une partie en cours est reprise, sinon null.
  const [repris, setRepris] = useState<number | null>(null)
  const [alerte, setAlerte] = useState<string | null>(null)

  const reponsesRef = useRef<Reponse[]>([])
  const file = useRef<Promise<void>>(Promise.resolve())
  const generation = useRef(0)

  const appliquer = useCallback((e: EtatParcours) => {
    setParcoursId(e.parcours.id)
    setDepart(e.depart)
    reponsesRef.current = e.reponses
    setReponses(e.reponses)
    setPerime(e.perime)
    setTermine(e.parcours.termine)
  }, [])

  // Aucun changement d'état avant la première attente : appelée depuis un effet.
  const charger = useCallback(async () => {
    try {
      const r = await appeler('/api/question-engine', { origine })
      if (!r.ok || !r.json?.etat) {
        setErreur(r.statut === 401 ? 'Ta session a expiré. Reconnecte-toi.' : String(r.json?.error ?? 'Impossible de démarrer le jeu.'))
        setStatut('erreur'); return
      }
      const etat = r.json.etat as EtatParcours
      appliquer(etat)
      setRepris(r.json.repris && etat.repondues > 0 ? etat.repondues : null)
      setStatut('pret')
    } catch {
      setErreur('Pas de connexion. Vérifie ton réseau et réessaie.')
      setStatut('erreur')
    }
  }, [origine, appliquer])

  // Les mises à jour d'état suivent toutes l'attente du réseau (même règle que l'écran Profil).
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void charger() }, [charger])

  const recommencer = useCallback(() => {
    setStatut('chargement'); setErreur(null)
    void charger()
  }, [charger])

  /** Reprend l'état du serveur ; les opérations encore en file sont abandonnées. */
  const recaler = useCallback(async (message: string) => {
    generation.current++
    try {
      const r = await appeler('/api/question-engine')
      const etat = r.json?.etat as EtatParcours | null | undefined
      if (etat) appliquer(etat)
      else if (r.ok) setTermine(true) // plus de parcours en cours : terminé ailleurs
    } catch { /* l'alerte suffit ; le prochain envoi réessaiera */ }
    setAlerte(message)
  }, [appliquer])

  const mettreEnFile = useCallback((op: Operation) => {
    const id = parcoursId
    if (!id) return
    file.current = file.current.then(async () => {
      if (op.generation !== generation.current) return
      try {
        const r = await appeler(`/api/question-engine/${id}`, op.corps)
        if (op.generation !== generation.current) return
        const etat = (r.ok ? r.json : r.json?.etat) as EtatParcours | undefined
        if (r.ok && etat && memes(etat.reponses, op.attendu)) return
        if (r.json?.code === 'version') { await recaler('Les questions viennent d\u2019être mises à jour.'); return }
        if (r.json?.code === 'termine') { await recaler('Cette partie a été terminée sur un autre appareil.'); return }
        await recaler('Tes réponses ont été resynchronisées : certaines peuvent t\u2019être redemandées.')
      } catch {
        await recaler('Connexion instable : tes dernières réponses n\u2019ont pas été enregistrées, elles vont t\u2019être redemandées.')
      }
    })
  }, [parcoursId, recaler])

  const question = useMemo(
    () => (depart && !perime && !termine ? prochaineQuestion(depart, reponses) : null),
    [depart, reponses, perime, termine],
  )

  const repondre = useCallback((p: Presentation, reponse: ReponseCarte | ReponsePaire) => {
    const r: Reponse = {
      question: p.id, version: VERSION_BANQUE, reponse,
      ...(p.format === 'paire' ? { presente: p.presente } : {}),
      le: new Date().toISOString(),
    }
    const apres = [...reponsesRef.current, r]
    reponsesRef.current = apres
    setReponses(apres)
    mettreEnFile({ corps: { action: 'repondre', question: p.id, reponse }, attendu: apres, generation: generation.current })
  }, [mettreEnFile])

  const annuler = useCallback(() => {
    if (reponsesRef.current.length === 0) return
    const apres = reponsesRef.current.slice(0, -1)
    reponsesRef.current = apres
    setReponses(apres)
    mettreEnFile({ corps: { action: 'annuler' }, attendu: apres, generation: generation.current })
  }, [mettreEnFile])

  /** Attend que les réponses en file soient parties (au plus `delai` ms). */
  const vider = useCallback((delai = 4000) =>
    Promise.race([file.current, new Promise<void>(r => setTimeout(r, delai))]), [])

  const terminer = useCallback(async (): Promise<boolean> => {
    if (!parcoursId) return false
    await vider()
    try {
      const r = await appeler(`/api/question-engine/${parcoursId}`, { action: 'terminer' })
      if (r.ok && r.json) { appliquer(r.json as unknown as EtatParcours); return true }
    } catch { /* message ci-dessous */ }
    setAlerte('La partie n\u2019a pas pu être terminée. Réessaie dans un instant.')
    return false
  }, [parcoursId, vider, appliquer])

  return {
    statut, erreur, question, reponses, perime, termine, repris, alerte,
    effacerAlerte: () => setAlerte(null),
    repondre, annuler, terminer, vider, recommencer,
  }
}

// ─── Progression ─────────────────────────────────────────────────────────────

export const ETAPES: { cle: Etape; libelle: string; questions: number }[] = [
  { cle: 'gouts', libelle: 'Goûts', questions: 16 },
  { cle: 'departage', libelle: 'Départage', questions: 3 },
  { cle: 'arbitrages', libelle: 'Arbitrages', questions: 9 },
  { cle: 'ambiance', libelle: 'Ambiance', questions: 4 },
  { cle: 'controles', libelle: 'Vérification', questions: 2 },
]

export function etapeDe(idQuestion: string): Etape | undefined {
  return estDepartage(idQuestion) ? 'departage' : questionDe(idQuestion)?.etape
}

/**
 * Remplissage de chaque étape, de 0 à 1. Le nombre de questions d'une étape
 * peut varier (départage, ambiance) : une étape passée compte pour pleine.
 */
export function progression(reponses: Reponse[], courante: Etape | null): number[] {
  const rangCourant = courante ? ETAPES.findIndex(e => e.cle === courante) : ETAPES.length
  return ETAPES.map((e, i) => {
    if (i < rangCourant) return 1
    if (i > rangCourant) return 0
    const faites = reponses.filter(r => etapeDe(r.question) === e.cle).length
    return Math.min(0.95, faites / e.questions)
  })
}
