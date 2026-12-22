// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
// ─── GET / POST /api/events/[id]/retour ───────────────────────────────────────
//
// Retour après l'événement (étape 7 du Question Engine).
//   GET  : où en est mon retour (statut, et la partie si elle existe)
//   POST : démarre mon retour, ou le reprend
// Les réponses, le récapitulatif et sa validation passent ensuite par les
// routes de la partie (/api/question-engine/[id]), comme pour le jeu.

import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { NextResponse } from 'next/server'
import { refusAcces } from '@/lib/iris/acces-evenement'
import { dateRetenueDe, participation, type LigneDisponibilite } from '@/lib/iris/participation'
import { demarrerRetour, lireRetour } from '@/lib/question-engine/stockage'
import { sortiePassee, type InfoRetour, type StatutRetour } from '@/lib/question-engine/retour'

/** Phase d'un événement conclu (scénario retenu écrit par persistWinningScenario). */
const PHASE_TERMINE = 7

type Refus = { code: 'annule' | 'pas_termine' | 'pas_encore' | 'non_participant'; message: string }

interface Instantane {
  date?: unknown
  windowEnd?: unknown
  activities?: { id: string; name: string; type: string }[]
}

/** Le retour est-il possible pour cette personne ? Si oui, les activités à noter. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function examiner(admin: any, eventId: string, userId: string): Promise<{ info: InfoRetour } | { refus: Refus }> {
  const { data: ev, error } = await admin.from('events')
    .select('id, name, phase, cancelled_at, created_by, selected_date, winning_scenario_snapshot')
    .eq('id', eventId).maybeSingle()
  if (error) throw new Error(`Lecture de l'événement : ${error.message}`)
  if (ev?.cancelled_at) return { refus: { code: 'annule', message: 'Cet événement a été annulé.' } }

  const instantane = (ev?.winning_scenario_snapshot ?? null) as Instantane | null
  const activites = Array.isArray(instantane?.activities) ? instantane.activities : []
  const date = typeof instantane?.date === 'string' ? instantane.date : null
  if (!ev || ev.phase !== PHASE_TERMINE || !date || activites.length === 0) {
    return { refus: { code: 'pas_termine', message: 'Le retour s\u2019ouvre une fois la sortie décidée et passée.' } }
  }
  if (!sortiePassee(date, typeof instantane?.windowEnd === 'number' ? instantane.windowEnd : null)) {
    return { refus: { code: 'pas_encore', message: 'La sortie n\u2019a pas encore eu lieu : reviens après.' } }
  }

  const { data: lignes, error: erreurLignes } = await admin.from('availabilities')
    .select('date, status').eq('event_id', eventId).eq('user_id', userId)
  if (erreurLignes) throw new Error(`Lecture des disponibilités : ${erreurLignes.message}`)
  const statut = participation({
    phase: ev.phase, organisateur: ev.created_by === userId,
    dateRetenue: dateRetenueDe(ev.selected_date), lignes: (lignes ?? []) as LigneDisponibilite[],
  })
  if (statut !== 'participant') {
    return { refus: { code: 'non_participant', message: 'Tu ne participais pas à cette sortie.' } }
  }

  // Le type noté est celui retenu dans le scénario ; le parent d'un sous-type sert de point de départ.
  const { data: lignesActivites, error: erreurActivites } = await admin.from('activities')
    .select('id, type_parent').in('id', activites.map(a => a.id))
  if (erreurActivites) throw new Error(`Lecture des activités : ${erreurActivites.message}`)
  const parents = new Map(((lignesActivites ?? []) as { id: string; type_parent: string | null }[]).map(a => [a.id, a.type_parent]))

  return { info: {
    evenement: { id: eventId, nom: ev.name ?? 'Sortie', date },
    activites: activites.map(a => ({ id: a.id, nom: a.name, type: a.type, parent: parents.get(a.id) ?? null })),
  } }
}

async function contexte(params: Promise<{ id: string }>) {
  const { id } = await params
  const supabase = await createClient()
  const admin = createAdminClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { reponse: NextResponse.json({ error: 'Non autorisé' }, { status: 401 }) }
  const refus = await refusAcces(admin, id, user)
  if (refus) return { reponse: refus }
  return { id, admin, user }
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const c = await contexte(params)
  if ('reponse' in c) return c.reponse
  try {
    const etat = await lireRetour(c.admin, c.user.id, c.id)
    if (etat) {
      const statut: StatutRetour = etat.parcours.termine ? 'donne' : 'en_cours'
      return NextResponse.json({ statut, etat })
    }
    const examen = await examiner(c.admin, c.id, c.user.id)
    if ('info' in examen) return NextResponse.json({ statut: 'a_donner' satisfies StatutRetour, etat: null })
    const statut: StatutRetour | null = examen.refus.code === 'pas_encore' ? 'pas_encore' : null
    return NextResponse.json({ statut, raison: examen.refus.code, message: examen.refus.message, etat: null })
  } catch (e) {
    console.error('GET /api/events/[id]/retour :', e)
    return NextResponse.json({ error: 'Lecture du retour impossible. Réessaie.' }, { status: 500 })
  }
}

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const c = await contexte(params)
  if ('reponse' in c) return c.reponse
  try {
    // Un retour commencé se reprend, même si les conditions ont changé depuis.
    const existant = await lireRetour(c.admin, c.user.id, c.id)
    if (existant) return NextResponse.json({ etat: existant, repris: true })
    const examen = await examiner(c.admin, c.id, c.user.id)
    if ('refus' in examen) return NextResponse.json({ error: examen.refus.message, code: examen.refus.code }, { status: 409 })
    return NextResponse.json(await demarrerRetour(c.admin, c.user.id, examen.info))
  } catch (e) {
    console.error('POST /api/events/[id]/retour :', e)
    return NextResponse.json({ error: 'Le retour n\u2019a pas pu démarrer. Réessaie.' }, { status: 500 })
  }
}
