// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

// Bilan du quorum, envoyé à l'organisateur le matin de la date limite de
// réponse. Événements créés sur le site seulement (décision du 31/12/2026) :
// l'appli aura des notifications. Rien n'est clôturé ni annulé d'office.

import type { SupabaseClient } from '@supabase/supabase-js'
import { disponiblesParDate, quorumActif } from '@/lib/iris/quorum'
import { sendQuorumEmail } from '@/lib/email/send'

/** Jours de rattrapage, si le passage quotidien ou l'envoi a échoué. */
const RATTRAPAGE_JOURS = 2

const JOUR_MS = 86_400_000
const jour = (d: string) => d.slice(0, 10)

export function formaterJour(date: string): string {
  return new Date(`${jour(date)}T00:00:00Z`)
    .toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
}

/** La date limite est-elle aujourd'hui, ou passée depuis peu ? */
export function bilanDu(deadline: string, maintenant: Date): boolean {
  const aujourdhui = Date.parse(maintenant.toISOString().slice(0, 10))
  const ecart = (aujourdhui - Date.parse(jour(deadline))) / JOUR_MS
  return ecart >= 0 && ecart <= RATTRAPAGE_JOURS
}

export async function envoyerBilansQuorum(admin: SupabaseClient, siteUrl: string): Promise<number> {
  const { data: evenements, error } = await admin
    .from('events')
    .select('id, name, created_by, quorum, deadline, proposed_dates, bilan_quorum_pour')
    .eq('phase', 2)
    .eq('origine', 'site')
    .is('cancelled_at', null)
    .not('quorum', 'is', null)
    .not('deadline', 'is', null)
  if (error) throw new Error(error.message)

  let envoyes = 0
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

    const { ok } = await sendQuorumEmail({
      to: organisateur.email,
      eventName: ev.name,
      eventUrl: `${siteUrl}/event/${ev.id}`,
      deadlineLabel: formaterJour(ev.deadline),
      quorum,
      dates,
    })
    if (!ok) continue
    envoyes++
    const { error: erreurMarque } = await admin
      .from('events').update({ bilan_quorum_pour: jour(ev.deadline) }).eq('id', ev.id)
    if (erreurMarque) console.error('Bilan quorum non marqué comme envoyé :', ev.id, erreurMarque.message)
  }
  return envoyes
}
