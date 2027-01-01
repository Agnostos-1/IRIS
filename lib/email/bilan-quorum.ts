// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

// Bilan du quorum, envoyé à l'organisateur le matin de la date limite de
// réponse : par email s'il a créé l'événement sur le site, par notification
// s'il l'a créé dans l'appli (décision du 31/12/2026). Rien n'est clôturé ni
// annulé d'office.

import type { SupabaseClient } from '@supabase/supabase-js'
import { disponiblesParDate, formaterJour, quorumActif } from '@/lib/iris/quorum'
import { sendQuorumEmail } from '@/lib/email/send'
import { notifier } from '@/lib/notifications/envoi'

/** Jours de rattrapage, si le passage quotidien ou l'envoi a échoué. */
const RATTRAPAGE_JOURS = 2

const JOUR_MS = 86_400_000
const jour = (d: string) => d.slice(0, 10)

/** La date limite est-elle aujourd'hui, ou passée depuis peu ? */
export function bilanDu(deadline: string, maintenant: Date): boolean {
  const aujourdhui = Date.parse(maintenant.toISOString().slice(0, 10))
  const ecart = (aujourdhui - Date.parse(jour(deadline))) / JOUR_MS
  return ecart >= 0 && ecart <= RATTRAPAGE_JOURS
}

type DateSuivie = { libelle: string; total: number; peutEtre: number }

/** Le bilan en une notification. `dates` : de la plus à la moins suivie. */
function resume(quorum: number, dates: DateSuivie[]): string {
  const meilleure = dates[0]
  if (!meilleure || meilleure.total < quorum) {
    const manque = quorum - (meilleure?.total ?? 0)
    return `Quorum non atteint : il manque ${manque} personne${manque > 1 ? 's' : ''} pour la date la plus suivie.`
  }
  const detail = meilleure.peutEtre > 0 ? `, dont ${meilleure.peutEtre} peut-être` : ''
  return `Quorum atteint : ${meilleure.libelle}, ${meilleure.total} disponibles${detail}. Tu peux clôturer.`
}

export async function envoyerBilansQuorum(admin: SupabaseClient, siteUrl: string): Promise<{ emails: number; notifications: number }> {
  const { data: evenements, error } = await admin
    .from('events')
    .select('id, name, created_by, quorum, deadline, proposed_dates, bilan_quorum_pour, origine')
    .eq('phase', 2)
    .in('origine', ['site', 'appli'])
    .is('cancelled_at', null)
    .not('quorum', 'is', null)
    .not('deadline', 'is', null)
  if (error) throw new Error(error.message)

  const envoyes = { emails: 0, notifications: 0 }
  for (const ev of evenements ?? []) {
    const quorum = quorumActif(ev)
    if (quorum === null || !bilanDu(ev.deadline, new Date())) continue
    if (ev.bilan_quorum_pour && jour(ev.bilan_quorum_pour) === jour(ev.deadline)) continue

    const [{ data: organisateur }, { data: lignes, error: erreurLignes }] = await Promise.all([
      admin.from('users').select('email').eq('id', ev.created_by).single(),
      admin.from('availabilities').select('date, status, submitted').eq('event_id', ev.id).eq('submitted', true),
    ])
    // Sans les réponses, le bilan serait faux : on réessaiera au prochain passage.
    if (erreurLignes || !organisateur?.email) {
      console.error('Bilan quorum impossible :', ev.id, erreurLignes?.message ?? 'organisateur sans adresse')
      continue
    }

    const compter = (statuts: string[]) => disponiblesParDate(
      (lignes ?? []).filter(l => statuts.includes(l.status))
        .map(l => ({ submitted: l.submitted, statuses: { [l.date]: l.status } })),
    )
    const total = compter(['ok', 'cond'])
    const peutEtre = compter(['cond'])
    const dates = [...new Set(((ev.proposed_dates ?? []) as { date: string }[]).map(d => d.date))]
      .map(date => ({ libelle: formaterJour(date), total: total[date] ?? 0, peutEtre: peutEtre[date] ?? 0 }))
      .sort((a, b) => b.total - a.total)

    let ok: boolean
    if (ev.origine === 'appli') {
      ok = (await notifier(admin, [ev.created_by], 'organisation', {
        titre: ev.name,
        corps: resume(quorum, dates),
        url: `/app/evenements/${ev.id}`,
        etiquette: `evenement-${ev.id}`,
      })).size > 0
      if (ok) envoyes.notifications++
    } else {
      ({ ok } = await sendQuorumEmail({
        to: organisateur.email,
        eventName: ev.name,
        eventUrl: `${siteUrl}/event/${ev.id}`,
        deadlineLabel: formaterJour(ev.deadline),
        quorum,
        dates,
      }))
      if (ok) envoyes.emails++
    }
    if (!ok) continue
    const { error: erreurMarque } = await admin
      .from('events').update({ bilan_quorum_pour: jour(ev.deadline) }).eq('id', ev.id)
    if (erreurMarque) console.error('Bilan quorum non marqué comme envoyé :', ev.id, erreurMarque.message)
  }
  return envoyes
}
