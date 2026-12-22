// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import { NextResponse } from 'next/server'
import type { createAdminClient } from '@/lib/supabase/admin'
import { BANDES_CARTE, VERSION_BANQUE } from './banque'
import type { ProfilDepart } from './modele'
import { prochaineQuestion, type Presentation } from './parcours'
import type { Reponse, ReponseCarte, ReponsePaire } from './types'

/**
 * Enregistrement des parties du Question Engine (tables créées par
 * supabase/sql/2026-12-22_question_engine.sql, réservées au serveur).
 *
 * Le serveur reste maître du déroulé : il recalcule la question attendue à
 * partir du profil de départ et des réponses déjà enregistrées, refuse une
 * réponse à une autre question, et enregistre lui-même ce qui a été présenté.
 * Le client n'envoie que l'identifiant de la question et la réponse.
 */

type Admin = ReturnType<typeof createAdminClient>

const PARCOURS = 'question_engine_parcours'
const REPONSES = 'question_engine_reponses'

export const ORIGINES = ['premier_lancement', 'affiner'] as const
export type Origine = (typeof ORIGINES)[number]

const REPONSES_CARTE: readonly string[] = [...Object.keys(BANDES_CARTE), 'passe']
const REPONSES_PAIRE: readonly string[] = ['gauche', 'droite', 'les_deux', 'aucun', 'passe']

/** Champs du profil copiés au départ : ceux dont l'estimation a besoin. */
const COLONNES_DEPART = 'activity_prefs, weights, social_level, budget, transport, distance_max'

interface LigneParcours {
  id: string
  user_id: string
  origine: Origine
  version_banque: number
  depart: ProfilDepart
  commence_le: string
  termine_le: string | null
}

interface LigneReponse {
  rang: number
  question: string
  reponse: string
  presente: Reponse['presente'] | null
  repondu_le: string
}

export interface EtatParcours {
  parcours: { id: string; origine: Origine; commence_le: string; termine: boolean }
  /** La banque a changé depuis le début du parcours : il ne peut plus continuer (ses réponses restent). */
  perime: boolean
  /** Question à poser, ou null : plus rien à demander, proposer le récapitulatif. */
  question: Presentation | null
  repondues: number
  /** Dernière réponse, pour pouvoir l'annuler. */
  derniere: { question: string; reponse: string } | null
  /**
   * Profil de départ et réponses enregistrées : l'appli refait le même calcul
   * (`prochaineQuestion`) pour afficher la question suivante sans attendre le
   * serveur, et se recale sur ces valeurs en cas d'écart.
   */
  depart: ProfilDepart
  reponses: Reponse[]
}

export type Resultat<T> =
  | { ok: true; valeur: T }
  | { ok: false; statut: number; code: string; message: string; etat?: EtatParcours }

const echec = (statut: number, code: string, message: string, etat?: EtatParcours): Resultat<never> =>
  ({ ok: false, statut, code, message, etat })

/** Réponse HTTP d'un résultat : la valeur telle quelle, ou { error, code, etat? }. */
export function versHttp<T>(r: Resultat<T>): NextResponse {
  if (r.ok) return NextResponse.json(r.valeur)
  return NextResponse.json({ error: r.message, code: r.code, ...(r.etat ? { etat: r.etat } : {}) }, { status: r.statut })
}

// ─── Lecture ─────────────────────────────────────────────────────────────────

export function reponsesDe(parcours: LigneParcours, lignes: LigneReponse[]): Reponse[] {
  return lignes.map(l => ({
    question: l.question,
    version: parcours.version_banque,
    reponse: l.reponse as ReponseCarte | ReponsePaire,
    ...(l.presente ? { presente: l.presente } : {}),
    le: l.repondu_le,
  }))
}

export function etatDe(parcours: LigneParcours, lignes: LigneReponse[]): EtatParcours {
  const perime = parcours.version_banque !== VERSION_BANQUE
  const termine = parcours.termine_le !== null
  const derniere = lignes.at(-1)
  const reponses = reponsesDe(parcours, lignes)
  return {
    parcours: { id: parcours.id, origine: parcours.origine, commence_le: parcours.commence_le, termine },
    perime,
    question: perime || termine ? null : prochaineQuestion(parcours.depart, reponses),
    repondues: lignes.length,
    derniere: derniere ? { question: derniere.question, reponse: derniere.reponse } : null,
    depart: parcours.depart,
    reponses,
  }
}

async function chargerReponses(admin: Admin, parcoursId: string): Promise<LigneReponse[]> {
  const { data, error } = await admin.from(REPONSES)
    .select('rang, question, reponse, presente, repondu_le')
    .eq('parcours_id', parcoursId)
    .order('rang', { ascending: true })
  if (error) throw new Error(`Lecture des réponses : ${error.message}`)
  return (data ?? []) as LigneReponse[]
}

async function parcoursEnCours(admin: Admin, userId: string): Promise<LigneParcours | null> {
  const { data, error } = await admin.from(PARCOURS).select('*')
    .eq('user_id', userId).is('termine_le', null).maybeSingle()
  if (error) throw new Error(`Lecture du parcours en cours : ${error.message}`)
  return data as LigneParcours | null
}

/** État du parcours en cours de la personne, ou null s'il n'y en a pas. */
export async function lireEtat(admin: Admin, userId: string): Promise<EtatParcours | null> {
  const parcours = await parcoursEnCours(admin, userId)
  return parcours ? etatDe(parcours, await chargerReponses(admin, parcours.id)) : null
}

// ─── Démarrage ───────────────────────────────────────────────────────────────

/**
 * Démarre un parcours, ou reprend celui en cours. Un parcours en cours dont
 * la banque a changé est terminé (ses réponses restent) et un nouveau commence.
 */
export async function demarrer(admin: Admin, userId: string, origine: Origine): Promise<Resultat<{ etat: EtatParcours; repris: boolean }>> {
  const existant = await parcoursEnCours(admin, userId)
  if (existant && existant.version_banque === VERSION_BANQUE) {
    return { ok: true, valeur: { etat: etatDe(existant, await chargerReponses(admin, existant.id)), repris: true } }
  }
  if (existant) {
    const { error } = await admin.from(PARCOURS).update({ termine_le: new Date().toISOString() })
      .eq('id', existant.id).is('termine_le', null)
    if (error) throw new Error(`Clôture d'un parcours périmé : ${error.message}`)
  }

  const { data: profil, error: erreurProfil } = await admin.from('users').select(COLONNES_DEPART).eq('id', userId).maybeSingle()
  if (erreurProfil) throw new Error(`Lecture du profil : ${erreurProfil.message}`)
  if (!profil) return echec(404, 'profil', 'Profil introuvable')

  const { data, error } = await admin.from(PARCOURS)
    .insert({ user_id: userId, origine, version_banque: VERSION_BANQUE, depart: profil })
    .select('*').single()
  if (error?.code === '23505') {
    // Un autre démarrage vient de créer le parcours en cours : on le reprend.
    const concurrent = await parcoursEnCours(admin, userId)
    if (concurrent) return { ok: true, valeur: { etat: etatDe(concurrent, await chargerReponses(admin, concurrent.id)), repris: true } }
  }
  if (error || !data) throw new Error(`Création du parcours : ${error?.message ?? 'aucune ligne'}`)
  return { ok: true, valeur: { etat: etatDe(data as LigneParcours, []), repris: false } }
}

// ─── Actions sur un parcours ─────────────────────────────────────────────────

export type Action =
  | { action: 'repondre'; question: string; reponse: string }
  | { action: 'annuler' }
  | { action: 'terminer' }

/** Lit et vérifie le corps d'une requête d'action. */
export function lireAction(corps: unknown): Action | null {
  if (!corps || typeof corps !== 'object') return null
  const c = corps as Record<string, unknown>
  if (c.action === 'annuler' || c.action === 'terminer') return { action: c.action }
  if (c.action === 'repondre' && typeof c.question === 'string' && typeof c.reponse === 'string'
    && c.question.length <= 20 && c.reponse.length <= 20) {
    return { action: 'repondre', question: c.question, reponse: c.reponse }
  }
  return null
}

export async function agir(admin: Admin, userId: string, parcoursId: string, action: Action): Promise<Resultat<EtatParcours>> {
  const { data, error } = await admin.from(PARCOURS).select('*')
    .eq('id', parcoursId).eq('user_id', userId).maybeSingle()
  if (error) throw new Error(`Lecture du parcours : ${error.message}`)
  // Le parcours d'une autre personne n'existe pas, vu d'ici.
  if (!data) return echec(404, 'introuvable', 'Parcours introuvable')
  const parcours = data as LigneParcours
  const lignes = await chargerReponses(admin, parcours.id)

  if (parcours.termine_le !== null) {
    return action.action === 'terminer'
      ? { ok: true, valeur: etatDe(parcours, lignes) } // déjà terminé : rien à faire
      : echec(409, 'termine', 'Ce parcours est terminé', etatDe(parcours, lignes))
  }

  if (action.action === 'terminer') {
    const termineLe = new Date().toISOString()
    const { error: e } = await admin.from(PARCOURS).update({ termine_le: termineLe })
      .eq('id', parcours.id).is('termine_le', null)
    if (e) throw new Error(`Clôture du parcours : ${e.message}`)
    return { ok: true, valeur: etatDe({ ...parcours, termine_le: termineLe }, lignes) }
  }

  if (action.action === 'annuler') {
    const derniere = lignes.at(-1)
    if (!derniere) return echec(409, 'rien', 'Aucune réponse à annuler', etatDe(parcours, lignes))
    const { error: e } = await admin.from(REPONSES).delete()
      .eq('parcours_id', parcours.id).eq('rang', derniere.rang)
    if (e) throw new Error(`Annulation : ${e.message}`)
    return { ok: true, valeur: etatDe(parcours, await chargerReponses(admin, parcours.id)) }
  }

  // Répondre.
  const etat = etatDe(parcours, lignes)
  if (etat.perime) return echec(409, 'version', 'Les questions ont changé depuis le début de ce parcours', etat)
  const derniere = lignes.at(-1)
  const memeQueLaDerniere = () => derniere?.question === action.question && derniere.reponse === action.reponse
  if (!etat.question || etat.question.id !== action.question) {
    // Un double envoi de la même réponse n'est pas une erreur.
    if (memeQueLaDerniere()) return { ok: true, valeur: etat }
    return echec(409, 'desynchronise', 'Cette question n\u2019est pas celle attendue', etat)
  }
  const valides = etat.question.format === 'carte' ? REPONSES_CARTE : REPONSES_PAIRE
  if (!valides.includes(action.reponse)) return echec(400, 'reponse', 'Réponse invalide pour cette question', etat)

  const { error: e } = await admin.from(REPONSES).insert({
    parcours_id: parcours.id,
    rang: lignes.length,
    question: action.question,
    reponse: action.reponse,
    presente: etat.question.format === 'paire' ? etat.question.presente : null,
  })
  if (e?.code === '23505') {
    // Une réponse est arrivée en même temps (double appui, deux appareils).
    const relues = await chargerReponses(admin, parcours.id)
    const relu = etatDe(parcours, relues)
    const r = relues.at(-1)
    if (r?.question === action.question && r.reponse === action.reponse) return { ok: true, valeur: relu }
    return echec(409, 'desynchronise', 'Une autre réponse vient d\u2019être enregistrée', relu)
  }
  if (e) throw new Error(`Enregistrement de la réponse : ${e.message}`)
  return { ok: true, valeur: etatDe(parcours, await chargerReponses(admin, parcours.id)) }
}

// ─── Réinitialisation du profil ──────────────────────────────────────────────

/** Efface toutes les parties d'une personne (les réponses suivent, par cascade). */
export async function supprimerParcours(admin: Admin, userId: string): Promise<void> {
  const { error } = await admin.from(PARCOURS).delete().eq('user_id', userId)
  if (error) throw new Error(`Suppression des réponses au jeu : ${error.message}`)
}
