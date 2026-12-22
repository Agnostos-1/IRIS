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
import { choisir, recapituler, recapitulerRetour, type Ligne, type ProfilActuel, type Recapitulatif } from './recapitulatif'
import {
  estDepartRetour, prochaineQuestionRetour, reponsesValides,
  type InfoRetour, type QuestionRetour,
} from './retour'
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

/** Origines d'une partie du jeu, que la personne peut démarrer elle-même. */
export const ORIGINES = ['premier_lancement', 'affiner'] as const
export type Origine = (typeof ORIGINES)[number]
/**
 * Toutes les parties : le retour après un événement (étape 7) en est une
 * aussi, liée à l'événement, démarrée par sa route (`/api/events/[id]/retour`).
 * Il ne compte pas comme « partie en cours » : il ne bloque pas le jeu.
 */
export type OrigineParcours = Origine | 'retour'

const REPONSES_CARTE: readonly string[] = [...Object.keys(BANDES_CARTE), 'passe']
const REPONSES_PAIRE: readonly string[] = ['gauche', 'droite', 'les_deux', 'aucun', 'passe']

/** Champs du profil copiés au départ : ceux dont l'estimation a besoin. */
const COLONNES_DEPART = 'activity_prefs, weights, social_level, budget, transport, distance_max'

interface LigneParcours {
  id: string
  user_id: string
  origine: OrigineParcours
  event_id?: string | null
  version_banque: number
  depart: ProfilDepart
  commence_le: string
  termine_le: string | null
  applique_le: string | null
  applique: Applique | null
}

/** Ce qui a été décidé au récapitulatif (colonne `applique`). */
export interface Applique {
  /** Lignes acceptées, telles qu'écrites dans le profil. */
  acceptees: Pick<Ligne, 'cle' | 'avant' | 'apres'>[]
  /** Lignes proposées et refusées. */
  refusees: Pick<Ligne, 'cle' | 'avant' | 'apres'>[]
}

interface LigneReponse {
  rang: number
  question: string
  reponse: string
  presente: Reponse['presente'] | null
  repondu_le: string
}

export interface EtatParcours {
  parcours: { id: string; origine: OrigineParcours; commence_le: string; termine: boolean; applique: boolean }
  /** La banque a changé depuis le début du parcours : il ne peut plus continuer (ses réponses restent). */
  perime: boolean
  /** Question à poser, ou null : plus rien à demander, proposer le récapitulatif. */
  question: Presentation | QuestionRetour | null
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

/** Activités d'un retour, ou null pour une partie du jeu. */
function infoRetour(parcours: LigneParcours): InfoRetour | null {
  return parcours.origine === 'retour' && estDepartRetour(parcours.depart) ? parcours.depart.retour : null
}

export function etatDe(parcours: LigneParcours, lignes: LigneReponse[]): EtatParcours {
  const retour = infoRetour(parcours)
  // Les questions d'un retour ne viennent pas de la banque : il ne se périme pas.
  const perime = !retour && parcours.version_banque !== VERSION_BANQUE
  // Une partie dont la décision est prise est close, même si sa clôture n'a pas pu être écrite.
  const termine = parcours.termine_le !== null || parcours.applique_le !== null
  const derniere = lignes.at(-1)
  const reponses = reponsesDe(parcours, lignes)
  return {
    parcours: { id: parcours.id, origine: parcours.origine, commence_le: parcours.commence_le, termine, applique: parcours.applique_le !== null },
    perime,
    question: perime || termine ? null
      : retour ? prochaineQuestionRetour(retour, reponses) : prochaineQuestion(parcours.depart, reponses),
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
    .eq('user_id', userId).is('termine_le', null).neq('origine', 'retour').maybeSingle()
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
  if (existant && existant.version_banque === VERSION_BANQUE && existant.applique_le === null) {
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

// ─── Retour après un événement ───────────────────────────────────────────────

async function retourDe(admin: Admin, userId: string, eventId: string): Promise<LigneParcours | null> {
  const { data, error } = await admin.from(PARCOURS).select('*')
    .eq('user_id', userId).eq('origine', 'retour').eq('event_id', eventId).maybeSingle()
  if (error) throw new Error(`Lecture du retour : ${error.message}`)
  return data as LigneParcours | null
}

/** Retour de la personne sur un événement, ou null s'il n'a pas commencé. */
export async function lireRetour(admin: Admin, userId: string, eventId: string): Promise<EtatParcours | null> {
  const parcours = await retourDe(admin, userId, eventId)
  return parcours ? etatDe(parcours, await chargerReponses(admin, parcours.id)) : null
}

/**
 * Démarre le retour sur un événement, ou reprend celui qui existe (un seul par
 * personne et par événement, terminé ou non). Les activités sont figées dans
 * `depart.retour` ; l'appelant a vérifié que le retour est possible.
 */
export async function demarrerRetour(admin: Admin, userId: string, info: InfoRetour): Promise<{ etat: EtatParcours; repris: boolean }> {
  const existant = await retourDe(admin, userId, info.evenement.id)
  if (existant) return { etat: etatDe(existant, await chargerReponses(admin, existant.id)), repris: true }

  const { data: profil, error: erreurProfil } = await admin.from('users').select(COLONNES_DEPART).eq('id', userId).maybeSingle()
  if (erreurProfil) throw new Error(`Lecture du profil : ${erreurProfil.message}`)
  const { data, error } = await admin.from(PARCOURS)
    .insert({
      user_id: userId, origine: 'retour', event_id: info.evenement.id, version_banque: VERSION_BANQUE,
      depart: { ...(profil ?? {}), retour: info },
    })
    .select('*').single()
  if (error?.code === '23505') {
    // Démarré au même moment ailleurs (double appui, deux appareils) : on le reprend.
    const concurrent = await retourDe(admin, userId, info.evenement.id)
    if (concurrent) return { etat: etatDe(concurrent, await chargerReponses(admin, concurrent.id)), repris: true }
  }
  if (error || !data) throw new Error(`Création du retour : ${error?.message ?? 'aucune ligne'}`)
  return { etat: etatDe(data as LigneParcours, []), repris: false }
}

/**
 * Retours de la personne, par événement : terminé (décidé ou clos) ou non.
 * Renvoie null si la lecture échoue (colonne absente tant que le SQL de
 * l'étape 7 n'est pas passé) : la liste des événements s'affiche alors sans.
 */
export async function retoursDe(admin: Admin, userId: string): Promise<Map<string, boolean> | null> {
  const { data, error } = await admin.from(PARCOURS).select('event_id, termine_le, applique_le')
    .eq('user_id', userId).eq('origine', 'retour')
  if (error) { console.error('Lecture des retours :', error.message); return null }
  return new Map((data ?? []).map(l => [l.event_id as string, l.termine_le !== null || l.applique_le !== null]))
}

// ─── Actions sur un parcours ─────────────────────────────────────────────────

export type Action =
  | { action: 'repondre'; question: string; reponse: string }
  | { action: 'annuler' }
  | { action: 'terminer' }
  | { action: 'appliquer'; acceptes: Record<string, unknown> }

/** Lit et vérifie le corps d'une requête d'action. */
export function lireAction(corps: unknown): Action | null {
  if (!corps || typeof corps !== 'object') return null
  const c = corps as Record<string, unknown>
  if (c.action === 'annuler' || c.action === 'terminer') return { action: c.action }
  if (c.action === 'repondre' && typeof c.question === 'string' && typeof c.reponse === 'string'
    && c.question.length <= 20 && c.reponse.length <= 20) {
    return { action: 'repondre', question: c.question, reponse: c.reponse }
  }
  if (c.action === 'appliquer' && c.acceptes && typeof c.acceptes === 'object' && !Array.isArray(c.acceptes)) {
    const acceptes = c.acceptes as Record<string, unknown>
    const cles = Object.keys(acceptes)
    if (cles.length <= 40 && cles.every(k => k.length <= 60)) return { action: 'appliquer', acceptes }
  }
  return null
}

async function chargerParcours(admin: Admin, userId: string, parcoursId: string): Promise<LigneParcours | null> {
  const { data, error } = await admin.from(PARCOURS).select('*')
    .eq('id', parcoursId).eq('user_id', userId).maybeSingle()
  if (error) throw new Error(`Lecture du parcours : ${error.message}`)
  // Le parcours d'une autre personne n'existe pas, vu d'ici.
  return data as LigneParcours | null
}

export async function agir(admin: Admin, userId: string, parcoursId: string, action: Action): Promise<Resultat<EtatParcours>> {
  if (action.action === 'appliquer') {
    const r = await appliquer(admin, userId, parcoursId, action.acceptes)
    return r.ok ? { ok: true, valeur: r.valeur.etat } : r
  }
  const parcours = await chargerParcours(admin, userId, parcoursId)
  if (!parcours) return echec(404, 'introuvable', 'Parcours introuvable')
  const lignes = await chargerReponses(admin, parcours.id)

  if (parcours.termine_le !== null || parcours.applique_le !== null) {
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
  const q = etat.question
  const valides = q.format === 'carte' ? REPONSES_CARTE : q.format === 'paire' ? REPONSES_PAIRE : reponsesValides(q)
  if (!valides.includes(action.reponse)) return echec(400, 'reponse', 'Réponse invalide pour cette question', etat)

  const { error: e } = await admin.from(REPONSES).insert({
    parcours_id: parcours.id,
    rang: lignes.length,
    question: action.question,
    reponse: action.reponse,
    presente: q.format === 'paire' ? q.presente : null,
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

// ─── Récapitulatif et écriture du profil ─────────────────────────────────────

const COLONNES_PROFIL = 'activity_prefs, weights, social_level, onboarding_done, updated_at'

type ProfilLu = ProfilActuel & { onboarding_done: boolean | null; updated_at: string }

/**
 * Vrai tant que la personne n'a jamais validé de profil (`onboarding_done`) :
 * l'appli lui propose alors le premier lancement plutôt que « Affiner ».
 */
export async function profilIncomplet(admin: Admin, userId: string): Promise<boolean> {
  const { data, error } = await admin.from('users').select('onboarding_done').eq('id', userId).maybeSingle()
  if (error) throw new Error(`Lecture du profil : ${error.message}`)
  return data?.onboarding_done !== true
}

async function lireProfil(admin: Admin, userId: string): Promise<ProfilLu | null> {
  const { data, error } = await admin.from('users').select(COLONNES_PROFIL).eq('id', userId).maybeSingle()
  if (error) throw new Error(`Lecture du profil : ${error.message}`)
  return data as ProfilLu | null
}

export interface EtatRecapitulatif {
  origine: OrigineParcours
  /** Changements proposés, comparés au profil actuel. */
  recapitulatif: Recapitulatif
  /** Déjà décidé : date et contenu. Le récapitulatif n'est alors plus modifiable. */
  applique: { le: string; detail: Applique | null } | null
}

/** Récapitulatif d'une partie de la personne (en cours ou terminée). */
export async function lireRecapitulatif(admin: Admin, userId: string, parcoursId: string): Promise<Resultat<EtatRecapitulatif>> {
  const parcours = await chargerParcours(admin, userId, parcoursId)
  if (!parcours) return echec(404, 'introuvable', 'Parcours introuvable')
  const profil = await lireProfil(admin, userId)
  if (!profil) return echec(404, 'profil', 'Profil introuvable')
  const reponses = reponsesDe(parcours, await chargerReponses(admin, parcours.id))
  return { ok: true, valeur: {
    origine: parcours.origine,
    recapitulatif: recapitulatifDe(parcours, reponses, profil),
    applique: parcours.applique_le ? { le: parcours.applique_le, detail: parcours.applique } : null,
  } }
}

/** Récapitulatif d'une partie : celui du jeu, ou celui d'un retour (notes des activités seulement). */
function recapitulatifDe(parcours: LigneParcours, reponses: Reponse[], profil: ProfilActuel): Recapitulatif {
  const retour = infoRetour(parcours)
  return retour ? recapitulerRetour(retour, reponses, profil) : recapituler(parcours.depart, reponses, profil)
}

const resume = (l: Ligne) => ({ cle: l.cle, avant: l.avant, apres: l.apres }) as Pick<Ligne, 'cle' | 'avant' | 'apres'>

/**
 * Écrit dans le profil les lignes acceptées et clôt la partie. `acceptes`
 * associe la clé de chaque ligne acceptée à la valeur affichée ; un objet vide
 * vaut « ne rien changer » (la décision est tout de même enregistrée).
 *
 * La première décision sur une partie du jeu marque aussi le profil comme
 * rempli (`onboarding_done`), même sans rien garder : les faits ont été
 * donnés et les goûts examinés. Le moteur ne tient compte que des profils
 * marqués. Un retour après un événement ne compte pas : il ne porte que sur
 * quelques activités.
 *
 * Une seule décision par partie : la partie est d'abord réservée
 * (`applique_le`), puis le profil est écrit à condition de ne pas avoir changé
 * depuis sa lecture. S'il a changé, on recalcule ; si les valeurs affichées ne
 * sont plus celles proposées, on refuse (409) avec le nouveau récapitulatif.
 */
export async function appliquer(admin: Admin, userId: string, parcoursId: string, acceptes: Record<string, unknown>):
  Promise<Resultat<{ applique: Applique; etat: EtatParcours }>> {
  const parcours = await chargerParcours(admin, userId, parcoursId)
  if (!parcours) return echec(404, 'introuvable', 'Parcours introuvable')
  if (parcours.applique_le) return echec(409, 'deja_applique', 'Ce récapitulatif a déjà été validé')
  const lignesReponses = await chargerReponses(admin, parcours.id)
  const reponses = reponsesDe(parcours, lignesReponses)

  const maintenant = new Date().toISOString()
  const { data: reserve, error: erreurReserve } = await admin.from(PARCOURS)
    .update({ applique_le: maintenant })
    .eq('id', parcours.id).eq('user_id', userId).is('applique_le', null)
    .select('id')
  if (erreurReserve) throw new Error(`Réservation du récapitulatif : ${erreurReserve.message}`)
  if (!reserve?.length) return echec(409, 'deja_applique', 'Ce récapitulatif a déjà été validé')

  // Tant que le profil n'est pas écrit, une erreur rend la décision à nouveau possible.
  let profilEcrit = false
  const liberer = async () => {
    await admin.from(PARCOURS).update({ applique_le: null }).eq('id', parcours.id).eq('applique_le', maintenant)
  }

  try {
    for (let essai = 0; ; essai++) {
      const profil = await lireProfil(admin, userId)
      if (!profil) { await liberer(); return echec(404, 'profil', 'Profil introuvable') }
      const recapitulatif = recapitulatifDe(parcours, reponses, profil)
      const choix = choisir(profil, recapitulatif, acceptes)
      if (!choix.ok) {
        await liberer()
        return { ok: false, statut: 409, code: 'recapitulatif_change',
          message: 'Ton profil a changé entre-temps : vérifie le récapitulatif mis à jour.' }
      }
      const marquer = parcours.origine !== 'retour' && profil.onboarding_done !== true
      const ecriture = { ...choix.modifications, ...(marquer ? { onboarding_done: true } : {}) }
      if (Object.keys(ecriture).length) {
        const { data: ecrit, error } = await admin.from('users')
          .update({ ...ecriture, updated_at: new Date().toISOString() })
          .eq('id', userId).eq('updated_at', profil.updated_at)
          .select('id')
        if (error) throw new Error(`Écriture du profil : ${error.message}`)
        // Profil modifié entre la lecture et l'écriture : on relit (une fois).
        if (!ecrit?.length) {
          if (essai >= 1) { await liberer(); return echec(409, 'profil_occupe', 'Ton profil est en cours de modification ailleurs. Réessaie.') }
          continue
        }
      }
      profilEcrit = true
      const applique: Applique = { acceptees: choix.acceptees.map(resume), refusees: choix.refusees.map(resume) }
      const { error: e } = await admin.from(PARCOURS)
        .update({ applique, termine_le: parcours.termine_le ?? maintenant }).eq('id', parcours.id)
      if (e) throw new Error(`Enregistrement de la décision : ${e.message}`)
      const etat = etatDe({ ...parcours, termine_le: parcours.termine_le ?? maintenant, applique_le: maintenant, applique }, lignesReponses)
      return { ok: true, valeur: { applique, etat } }
    }
  } catch (e) {
    if (!profilEcrit) await liberer().catch(() => {})
    throw e
  }
}

// ─── Réinitialisation du profil ──────────────────────────────────────────────

/** Efface toutes les parties d'une personne (les réponses suivent, par cascade). */
export async function supprimerParcours(admin: Admin, userId: string): Promise<void> {
  const { error } = await admin.from(PARCOURS).delete().eq('user_id', userId)
  if (error) throw new Error(`Suppression des réponses au jeu : ${error.message}`)
}
