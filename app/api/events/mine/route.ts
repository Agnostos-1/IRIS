// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
// ─── GET /api/events/mine ──────────────────────────────────────────────────────

import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { NextResponse } from 'next/server'
import { dateRetenueDe, participation, PHASE_DISPONIBILITES_CLOSES, type LigneDisponibilite } from '@/lib/iris/participation'
import { retoursDe } from '@/lib/question-engine/stockage'
import { JOURS_SIGNALEMENT, joursDepuis, maintenantParis, sortiePassee, type StatutRetour } from '@/lib/question-engine/retour'

/** Phase d'un événement conclu. */
const PHASE_TERMINE = 7

// Liste les événements auxquels j'ai pris part d'une façon ou d'une autre — organisé,
// membre d'un groupe lié, invité nommément, ou extra par email — pour le sélecteur
// "Dupliquer un événement existant" à la création. N'importe quel participant peut
// dupliquer, pas seulement l'organisateur d'origine (le budget masqué reste protégé
// séparément par la route duplicate-source elle-même).

export async function GET(req: Request) {
  const supabase      = await createClient()
  const adminSupabase = createAdminClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const q = searchParams.get('q')?.trim() ?? ''

  const { data: ownedGroups } = await adminSupabase.from('groups').select('id').eq('owner_id', user.id)
  const { data: memberGroups } = await adminSupabase.from('group_members').select('group_id').eq('user_id', user.id).in('status', ['active', 'invited'])
  const myGroupIds = [...new Set([...(ownedGroups ?? []).map(g => g.id), ...(memberGroups ?? []).map(m => m.group_id)])]

  let query = adminSupabase
    .from('events')
    .select('id, name, phase, selected_date, proposed_dates, created_at, created_by, group_id, group_ids, invited_member_ids, extra_emails, cancelled_at, jour_sortie:winning_scenario_snapshot->>date, fin_sortie:winning_scenario_snapshot->windowEnd, groups(name)')
    .order('created_at', { ascending: false })
    .limit(200)

  if (q.length > 0) query = query.ilike('name', `%${q}%`)

  const { data: rawEvents, error } = await query
  if (error) {
    console.error('GET /api/events/mine — échec:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  function toIdArray(v: unknown): string[] {
    if (Array.isArray(v)) return v
    if (typeof v === 'string') { try { const p = JSON.parse(v); return Array.isArray(p) ? p : [] } catch { return [] } }
    return []
  }

  const events = (rawEvents ?? []).filter(e => {
    if (e.created_by === user.id) return true
    if (e.group_id && myGroupIds.includes(e.group_id)) return true
    if (toIdArray(e.group_ids).some(gid => myGroupIds.includes(gid))) return true
    if (e.invited_member_ids?.includes(user.id)) return true
    if (user.email && (e.extra_emails ?? []).includes(user.email)) return true
    return false
  }).slice(0, 30)

  // Mes réponses, pour les événements dont les disponibilités sont closes :
  // ceux auxquels je ne participe plus sont rangés à part dans l'application.
  const closIds = events.filter(e => (e.phase ?? 0) >= PHASE_DISPONIBILITES_CLOSES).map(e => e.id)
  const { data: mesLignes } = closIds.length > 0
    ? await adminSupabase.from('availabilities').select('event_id, date, status').eq('user_id', user.id).in('event_id', closIds)
    : { data: [] }
  const lignesParEvenement = new Map<string, LigneDisponibilite[]>()
  for (const l of (mesLignes ?? []) as (LigneDisponibilite & { event_id: string })[]) {
    lignesParEvenement.set(l.event_id, [...(lignesParEvenement.get(l.event_id) ?? []), l])
  }

  // Retour après l'événement (étape 7) : seulement pour les sorties conclues et passées.
  // Événements que j'ai masqués de ma liste (table privée, SQL du 31/12/2026).
  // Une erreur (table pas encore créée) ne doit pas priver de la liste : on
  // considère alors que rien n'est masqué.
  const masques = new Set<string>()
  if (events.length > 0) {
    const { data: lignesMasquees, error: erreurMasques } = await adminSupabase
      .from('evenements_masques').select('event_id').eq('user_id', user.id).in('event_id', events.map(e => e.id))
    if (erreurMasques) console.error('GET /api/events/mine — masqués illisibles:', erreurMasques.message)
    for (const l of lignesMasquees ?? []) masques.add(l.event_id)
  }

  const termines = events.filter(e => e.phase === PHASE_TERMINE && !e.cancelled_at)
  const mesRetours = termines.length > 0 ? await retoursDe(adminSupabase, user.id) : new Map<string, boolean>()
  const maintenant = maintenantParis()

  const results = events.map(e => {
    const selectedDate = e.selected_date as { date?: string; label?: string } | null
    const firstProposed = Array.isArray(e.proposed_dates) && e.proposed_dates.length > 0
      ? (typeof e.proposed_dates[0] === 'string' ? e.proposed_dates[0] : (e.proposed_dates[0] as { date?: string })?.date)
      : null
    const maParticipation = participation({
      phase: (e.phase as number) ?? 0,
      organisateur: e.created_by === user.id,
      dateRetenue: dateRetenueDe(e.selected_date),
      lignes: lignesParEvenement.get(e.id) ?? [],
    })
    let retour: StatutRetour | null = null
    const jour = typeof e.jour_sortie === 'string' ? e.jour_sortie : null
    if (mesRetours && e.phase === PHASE_TERMINE && !e.cancelled_at && jour && maParticipation === 'participant') {
      const fait = mesRetours.get(e.id)
      if (fait !== undefined) retour = fait ? 'donne' : 'en_cours'
      else if (!sortiePassee(jour, typeof e.fin_sortie === 'number' ? e.fin_sortie : null, maintenant)) retour = 'pas_encore'
      else if (joursDepuis(jour, maintenant) <= JOURS_SIGNALEMENT) retour = 'a_donner'
    }
    // Passé : la sortie retenue est finie (fenêtre horaire close), ou, sans
    // scénario retenu, sa date est dépassée (événement resté en route).
    const jourRetenu = jour ?? dateRetenueDe(e.selected_date)
    const passe = jourRetenu != null
      && sortiePassee(jourRetenu, jour && typeof e.fin_sortie === 'number' ? e.fin_sortie : null, maintenant)
    return {
      id:        e.id,
      name:      e.name,
      groupName: (e.groups as unknown as { name: string } | null)?.name ?? null,
      dateLabel: selectedDate?.label ?? selectedDate?.date ?? firstProposed ?? null,
      // Ajouté pour la liste de l'application : la phase est le repère central
      // d'IRIS. Le sélecteur de duplication, seul autre consommateur, l'ignore.
      phase:     (e.phase as number) ?? 0,
      participation: maParticipation,
      // Retour après la sortie : à donner, en cours, donné ; null si sans objet.
      retour,
      // Pour les sections de la liste de l'appli (Historique, Masqués). Rien
      // n'est retiré de la réponse : la reprise d'un événement, la duplication
      // du site et les retours en attente reçoivent toujours tout.
      passe,
      annule: !!e.cancelled_at,
      masque: masques.has(e.id),
    }
  })

  return NextResponse.json({ events: results })
}
