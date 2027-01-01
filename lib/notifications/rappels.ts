// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

// Rappels envoyés par la tâche du matin (/api/cron/reminders). Côté serveur
// seulement. Chaque rappel vise un jour précis : un seul passage par jour
// suffit à ne pas le répéter, sans rien enregistrer.

import type { SupabaseClient } from '@supabase/supabase-js'
import { sendDeadlineReminderEmail } from '@/lib/email/send'
import {
  PHASE_VOTE, chargerEvenement, computeDeadlineProgress, finalistesDuVote, tally,
} from '@/lib/iris/conclusion-vote'
import { COLONNES_ACCES, groupesDe } from '@/lib/iris/acces-evenement'
import { formaterJour } from '@/lib/iris/quorum'
import { minutesToTime } from '@/lib/iris/scenario-engine'
import { joursDepuis, maintenantParis } from '@/lib/question-engine/retour'
import { notifier } from './envoi'
import { personnesConcernees, sansMasques, type EvenementNotifie } from './evenement'

const JOUR_MS = 86_400_000
const PHASE_TERMINE = 7

/** Traite chaque événement à part : l'échec de l'un ne prive pas les autres. */
async function pourChacun<E extends { id: string }>(quoi: string, evenements: E[], f: (ev: E) => Promise<void>) {
  for (const ev of evenements) {
    try { await f(ev) } catch (e) { console.error(`${quoi} impossible :`, ev.id, e) }
  }
}

/**
 * Deux jours avant la date limite, à ceux qui n'ont pas répondu : par
 * notification si un appareil est joint, sinon par email.
 */
export async function rappelerReponses(admin: SupabaseClient, siteUrl: string) {
  const { data, error } = await admin
    .from('events')
    .select(`${COLONNES_ACCES}, name, phase, selected_date, deadline`)
    .eq('phase', 2)
    .eq('auto_reminder', true)
    .is('cancelled_at', null)
    .is('reminder_sent_at', null)
    .not('deadline', 'is', null)
  if (error) throw new Error(error.message)

  const envoyes = { emails: 0, notifications: 0 }
  const dus = ((data ?? []) as unknown as (EvenementNotifie & { deadline: string })[])
    .filter(ev => joursDepuis(ev.deadline.slice(0, 10)) === -2)
  await pourChacun('Rappel de réponse', dus, async ev => {
    const [{ ids, sansCompte }, { data: reponses, error: e1 }] = await Promise.all([
      personnesConcernees(admin, ev),
      admin.from('availabilities').select('user_id').eq('event_id', ev.id).eq('submitted', true),
    ])
    if (e1) throw new Error(e1.message)
    const ontRepondu = new Set((reponses ?? []).map(r => r.user_id))
    const attendus = await sansMasques(admin, ev.id, ids.filter(id => !ontRepondu.has(id)))
    const { data: comptes, error: e2 } = attendus.length > 0
      ? await admin.from('users').select('id, email').in('id', attendus)
      : { data: [], error: null }
    if (e2) throw new Error(e2.message)

    const jour = formaterJour(ev.deadline)
    const joints = await notifier(admin, attendus, 'rappels', {
      titre: ev.name,
      corps: `Il te reste deux jours pour répondre, jusqu’au ${jour}.`,
      url: `/app/evenements/${ev.id}`,
      etiquette: `evenement-${ev.id}`,
    })
    envoyes.notifications += joints.size

    const adresses = [...(comptes ?? []).filter(c => !joints.has(c.id)).map(c => c.email), ...sansCompte]
    for (const to of adresses.filter(Boolean)) {
      const { ok } = await sendDeadlineReminderEmail({
        to, eventName: ev.name, eventUrl: `${siteUrl}/event/${ev.id}`, deadlineLabel: jour,
      })
      if (ok) envoyes.emails++
    }
    await admin.from('events').update({ reminder_sent_at: new Date().toISOString() }).eq('id', ev.id)
  })
  return envoyes
}

/**
 * Votes en cours : rappel à ceux qui n'ont pas voté quand il reste moins d'un
 * jour, et conclusion des votes expirés. Sans elle, un vote expiré n'était
 * conclu (et le résultat annoncé) que si quelqu'un rouvrait sa page.
 */
export async function suivreVotes(admin: SupabaseClient) {
  const { data, error } = await admin
    .from('events').select('id').eq('phase', PHASE_VOTE).is('cancelled_at', null)
  if (error) throw new Error(error.message)

  const bilan = { notifications: 0, conclus: 0 }
  await pourChacun('Suivi du vote', data ?? [], async ({ id }) => {
    const ev = await chargerEvenement(admin, id)
    if (!ev) return
    const retenue = ev.selected_date as { date?: string; startTime?: string } | null
    const { isExpired, deadlineISO } = computeDeadlineProgress(ev.vote_started_at, retenue?.date, retenue?.startTime)
    if (!deadlineISO) return
    const fin = new Date(deadlineISO)
    if (!isExpired && fin.getTime() - Date.now() > JOUR_MS) return

    const { finalists, voterIds } = await finalistesDuVote(admin, id)
    if (voterIds.length === 0 || finalists.length === 0) return
    if (isExpired) {
      await tally(admin, id, groupesDe(ev), finalists, voterIds, null)
      bilan.conclus++
      return
    }

    const { data: votes, error: e } = await admin.from('votes').select('user_id').eq('event_id', id)
    if (e) throw new Error(e.message)
    const ontVote = new Set((votes ?? []).map(v => v.user_id))
    const limite = maintenantParis(fin)
    const quand = limite.jour === maintenantParis().jour ? 'aujourd’hui' : 'demain'
    const joints = await notifier(admin, await sansMasques(admin, id, voterIds.filter(v => !ontVote.has(v))), 'rappels', {
      titre: ev.name,
      corps: `Tu n’as pas encore voté. Le vote se termine ${quand} à ${minutesToTime(limite.minutes)}.`,
      url: `/app/evenements/${id}/vote`,
      etiquette: `evenement-${id}`,
    })
    bilan.notifications += joints.size
  })
  return bilan
}

type Instantane = {
  date?: string; windowStart?: number
  activities?: { name: string }[]; timeline?: { start: number }[]
}

/** La veille d'une sortie décidée, puis le lendemain pour demander un avis. */
export async function rappelerSorties(admin: SupabaseClient) {
  const aujourdhui = Date.parse(maintenantParis().jour)
  const jour = (ecart: number) => new Date(aujourdhui + ecart * JOUR_MS).toISOString().slice(0, 10)
  const demain = jour(1), hier = jour(-1)

  const { data, error } = await admin
    .from('events')
    .select(`${COLONNES_ACCES}, name, phase, selected_date, winning_scenario_snapshot`)
    .eq('phase', PHASE_TERMINE)
    .is('cancelled_at', null)
    .in('winning_scenario_snapshot->>date', [demain, hier])
  if (error) throw new Error(error.message)

  const bilan = { veille: 0, retour: 0 }
  const evenements = (data ?? []) as unknown as (EvenementNotifie & { winning_scenario_snapshot: Instantane | null })[]
  await pourChacun('Rappel de sortie', evenements, async ev => {
    const sortie = ev.winning_scenario_snapshot
    if (!sortie?.activities?.length) return
    const { ids } = await personnesConcernees(admin, ev)
    const participants = await sansMasques(admin, ev.id, ids)

    if (sortie.date === demain) {
      const debut = sortie.timeline?.[0]?.start ?? sortie.windowStart
      const heure = typeof debut === 'number' ? `, à ${minutesToTime(Math.round(debut))}` : ''
      bilan.veille += (await notifier(admin, participants, 'rappels', {
        titre: ev.name,
        corps: `C’est demain${heure} : ${sortie.activities.map(a => a.name).join(' + ')}.`,
        url: `/app/evenements/${ev.id}/resultats`,
        etiquette: `evenement-${ev.id}`,
      })).size
    } else if (sortie.date === hier) {
      const { data: retours, error: e } = await admin
        .from('question_engine_parcours').select('user_id, termine_le').eq('origine', 'retour').eq('event_id', ev.id)
      if (e) throw new Error(e.message)
      const donnes = new Set((retours ?? []).filter(r => r.termine_le).map(r => r.user_id))
      bilan.retour += (await notifier(admin, participants.filter(id => !donnes.has(id)), 'rappels', {
        titre: ev.name,
        corps: 'Alors, c’était comment ? Donne ton avis en quelques cartes.',
        url: `/app/evenements/${ev.id}/retour`,
        etiquette: `evenement-${ev.id}`,
      })).size
    }
  })
  return bilan
}
