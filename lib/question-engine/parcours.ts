// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import {
  AMBIANCES_TEXTE, BANDES_CARTE, QUESTIONS, TYPES, VALEURS_CARTE, VALEURS_NEUTRES, VARIANTES_AMBIANCE,
} from './banque'
import { contexteDe, type Contexte, type ProfilDepart, type SituationResolue } from './modele'
import type {
  Etape, Niveau, Question, QuestionCarte, QuestionDepartage, QuestionPaire, Reponse, ReponseCarte, Situation,
} from './types'

/**
 * Déroulé du parcours : quelle question vient ensuite, et ce qu'elle montre.
 *
 * Tout se recalcule depuis le profil de départ et la liste des réponses : pas
 * d'état caché, donc un parcours interrompu reprend où il en était, et la même
 * suite de réponses produit toujours la même suite de questions.
 */

export const PREFERENCE_INCONNUE = 50
const PAS_DEPARTAGE = 3

/** Une note de 50 est la valeur par défaut : elle ne dit rien des goûts de la personne. */
export function noteConnue(note: number | undefined): note is number {
  return note !== undefined && note !== PREFERENCE_INCONNUE
}

/** Note après une carte seule : gardée si elle est déjà dans la plage de la réponse, sinon valeur de départ. */
export function noteApresCarte(actuelle: number | undefined, reponse: Exclude<ReponseCarte, 'passe'>): number {
  const [bas, haut] = BANDES_CARTE[reponse]
  if (noteConnue(actuelle) && actuelle >= bas && actuelle <= haut) return actuelle
  return VALEURS_CARTE[reponse]
}

export interface EtatVivant {
  /** Note courante de chaque type racine (50 si inconnue). */
  prefs: Record<string, number>
  /** Note issue des seules cartes (sans le départage) : centre de l'estimation. */
  prefsCartes: Record<string, number>
  /** Réponse donnée à la carte de chaque type, s'il y en a une. */
  niveaux: Record<string, Exclude<ReponseCarte, 'passe'>>
  /** Intervalle où se trouve l'ambiance préférée, d'après les paires d'ambiance. */
  ambiance: { bas: number; haut: number; renseignee: boolean }
  ambianceDepart: number
}

const ORDRE_CARTES = new Map(TYPES.map((t, i) => [t.cle, i]))

function borner(v: number, bas: number, haut: number) { return Math.min(haut, Math.max(bas, v)) }

export function etatVivant(depart: ProfilDepart, reponses: Reponse[]): EtatVivant {
  const prefs: Record<string, number> = {}
  for (const t of TYPES) prefs[t.cle] = depart.activity_prefs?.[t.cle] ?? PREFERENCE_INCONNUE
  const niveaux: EtatVivant['niveaux'] = {}
  const ambiance = { bas: 1, haut: 5, renseignee: false }

  for (const r of reponses) {
    const q = questionDe(r.question)
    // Une valeur inconnue (réponse corrompue, version future) est ignorée comme « Passer ».
    if (q?.format === 'carte' && Object.hasOwn(BANDES_CARTE, r.reponse)) {
      const rep = r.reponse as Exclude<ReponseCarte, 'passe'>
      prefs[q.type] = noteApresCarte(prefs[q.type], rep)
      niveaux[q.type] = rep
    }
  }
  const prefsCartes = { ...prefs }

  for (const r of reponses) {
    if (estDepartage(r.question) && r.presente?.gauche && r.presente.droite && (r.reponse === 'gauche' || r.reponse === 'droite')) {
      const gagnant = r.reponse === 'gauche' ? r.presente.gauche.type : r.presente.droite.type
      const perdant = r.reponse === 'gauche' ? r.presente.droite.type : r.presente.gauche.type
      if (!(gagnant in prefs) || !(perdant in prefs) || gagnant === perdant) continue
      const bande = (t: string) => (niveaux[t] ? BANDES_CARTE[niveaux[t]] : [0, 100]) as readonly [number, number]
      prefs[gagnant] = borner(prefs[gagnant] + PAS_DEPARTAGE, ...bande(gagnant))
      prefs[perdant] = borner(prefs[perdant] - PAS_DEPARTAGE, ...bande(perdant))
    }
    const q = questionDe(r.question)
    if (q?.format === 'paire' && estPaireAmbiance(q) && !q.controle) {
      const a = q.gauche.ambiance as number, b = q.droite.ambiance as number
      const milieu = (a + b) / 2
      if (r.reponse === 'gauche' || r.reponse === 'droite') {
        const choisi = r.reponse === 'gauche' ? a : b
        if (choisi < milieu) ambiance.haut = Math.min(ambiance.haut, milieu)
        else ambiance.bas = Math.max(ambiance.bas, milieu)
        ambiance.renseignee = true
      } else if (r.reponse === 'les_deux') {
        ambiance.bas = Math.max(ambiance.bas, milieu - 0.5)
        ambiance.haut = Math.min(ambiance.haut, milieu + 0.5)
        ambiance.renseignee = true
      }
      if (ambiance.bas > ambiance.haut) ambiance.bas = ambiance.haut // réponses contradictoires : on garde la dernière borne
    }
  }
  return { prefs, prefsCartes, niveaux, ambiance, ambianceDepart: depart.social_level ?? 3 }
}

/** Paire dont seule l'ambiance (chiffrée) diffère, sur un même type nommé. */
function estPaireAmbiance(q: QuestionPaire): boolean {
  return 'cle' in q.gauche.type && 'cle' in q.droite.type && q.gauche.type.cle === q.droite.type.cle
    && typeof q.gauche.ambiance === 'number' && typeof q.droite.ambiance === 'number'
}

// ─── Résolution des rangs et des ambiances relatives ─────────────────────────

/** Types racine du plus apprécié au moins apprécié ; à égalité, ordre des cartes. */
export function classement(etat: EtatVivant): string[] {
  return TYPES.map(t => t.cle).sort((a, b) => (etat.prefs[b] - etat.prefs[a]) || (ORDRE_CARTES.get(a)! - ORDRE_CARTES.get(b)!))
}

export function resoudreRang(etat: EtatVivant, rang: 'prefere' | 'second' | 'moyen'): string {
  const ordre = classement(etat)
  if (rang === 'prefere') return ordre[0]
  if (rang === 'second') return ordre[1]
  const notes = TYPES.map(t => etat.prefs[t.cle]).sort((a, b) => a - b)
  const mediane = (notes[7] + notes[8]) / 2
  return ordre.slice(2).sort((a, b) =>
    (Math.abs(etat.prefs[a] - mediane) - Math.abs(etat.prefs[b] - mediane)) || (ORDRE_CARTES.get(a)! - ORDRE_CARTES.get(b)!))[0]
}

/** Ambiance préférée estimée à ce stade (continue). */
export function ambianceEstimee(etat: EtatVivant): number {
  return etat.ambiance.renseignee ? (etat.ambiance.bas + etat.ambiance.haut) / 2 : etat.ambianceDepart
}

/** Niveau entier le plus proche ; à mi-chemin, vers l'extrémité la plus proche. */
export function niveauIdeal(s: number): Niveau {
  const bas = Math.floor(s), haut = Math.ceil(s)
  if (bas === haut) return borner(bas, 1, 5) as Niveau
  const n = s - bas < haut - s ? bas : s - bas > haut - s ? haut : (s < 3 ? bas : haut)
  return borner(n, 1, 5) as Niveau
}

export function niveauOppose(s: number): Niveau {
  return s <= 3 ? 5 : 1
}

function resoudreAmbiance(etat: EtatVivant, a: Situation['ambiance']): Niveau {
  const s = ambianceEstimee(etat)
  const v = a ?? VALEURS_NEUTRES.ambiance
  if (v === 'ideale') return niveauIdeal(s)
  if (v === 'opposee') return niveauOppose(s)
  return v
}

export function resoudreSituation(etat: EtatVivant, s: Situation): SituationResolue {
  return {
    type: 'cle' in s.type ? s.type.cle : resoudreRang(etat, s.type.rang),
    prix: s.prix ?? VALEURS_NEUTRES.prix,
    trajet: s.trajet ?? VALEURS_NEUTRES.trajet,
    ambiance: resoudreAmbiance(etat, s.ambiance),
    creneau: s.creneau ?? VALEURS_NEUTRES.creneau,
    attente: s.attente ?? VALEURS_NEUTRES.attente,
  }
}

/** Situation telle qu'elle avait été présentée, pour refaire le calcul à l'identique. */
export function situationEnregistree(s: Situation, presente: { type: string; ambiance?: Niveau }, ambianceSiAbsente: Niveau): SituationResolue {
  return {
    type: presente.type,
    prix: s.prix ?? VALEURS_NEUTRES.prix,
    trajet: s.trajet ?? VALEURS_NEUTRES.trajet,
    ambiance: presente.ambiance ?? ambianceSiAbsente,
    creneau: s.creneau ?? VALEURS_NEUTRES.creneau,
    attente: s.attente ?? VALEURS_NEUTRES.attente,
  }
}

// ─── Questions ───────────────────────────────────────────────────────────────

const PAR_ID = new Map(QUESTIONS.map(q => [q.id, q]))
const DEPARTAGE = QUESTIONS.find((q): q is QuestionDepartage => q.format === 'departage')

/** Les paires de départage sont enregistrées sous « D1-1 », « D1-2 »… */
export function estDepartage(id: string): boolean {
  return !!DEPARTAGE && id.startsWith(`${DEPARTAGE.id}-`)
}

export function questionDe(id: string): Question | undefined {
  return PAR_ID.get(id)
}

/** Situation des deux côtés d'un départage : seules les activités diffèrent. */
export const SITUATION_DEPARTAGE: Situation = { type: { rang: 'prefere' }, texte: '{activite}' }

export interface OptionPresentee {
  type: string
  /** Texte de l'option, jetons remplacés, majuscule initiale. */
  texte: string
  /** Fichier sous public/question-engine/. */
  illustration: string
  /** Même image que l'autre côté : à afficher retournée horizontalement. */
  miroir: boolean
  /** Attributs affichés par-dessus l'image (seulement ceux que la question fixe). */
  badges: string[]
  situation: SituationResolue
}

/** Une question prête à afficher ; `etape` sert à montrer la progression. */
export type Presentation =
  | { id: string; format: 'carte'; etape: Etape; intitule: string; option: OptionPresentee }
  | { id: string; format: 'paire'; etape: Etape; intitule: string; gauche: OptionPresentee; droite: OptionPresentee; presente: NonNullable<Reponse['presente']> }

const TYPE_PAR_CLE = new Map(TYPES.map(t => [t.cle, t]))

function majuscule(t: string) { return t.charAt(0).toUpperCase() + t.slice(1) }

function duree(minutes: number): string {
  if (minutes < 60) return `${minutes} min`
  const h = Math.floor(minutes / 60), m = minutes % 60
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`
}

function badges(s: Situation, r: SituationResolue, c: Contexte): string[] {
  const b: string[] = []
  if (s.prix !== undefined) b.push(`${Math.round(r.prix * c.budget)} €`)
  if (s.trajet !== undefined) b.push(duree(r.trajet))
  if (s.ambiance !== undefined) b.push(`Ambiance ${AMBIANCES_TEXTE[r.ambiance as Niveau]}`)
  if (s.creneau !== undefined) b.push(r.creneau >= 1 ? 'Jusqu\u2019au bout' : 'Tu pars avant la fin')
  if (s.attente !== undefined) b.push(r.attente > 0 ? `${duree(r.attente)} d\u2019attente` : 'Sans attente')
  return b
}

function illustrationDe(r: SituationResolue, ambianceFixee: boolean): string {
  const variante = ambianceFixee ? VARIANTES_AMBIANCE.find(v => v.type === r.type && v.ambiance === r.ambiance) : undefined
  return variante?.fichier ?? TYPE_PAR_CLE.get(r.type)!.illustration.fichier
}

function presenterOption(s: Situation, r: SituationResolue, c: Contexte): OptionPresentee {
  const t = TYPE_PAR_CLE.get(r.type)!
  const texte = s.texte
    .replaceAll('{activite}', t.nom)
    .replaceAll('{ambiance}', AMBIANCES_TEXTE[r.ambiance as Niveau])
  return {
    type: r.type, texte: majuscule(texte), illustration: illustrationDe(r, s.ambiance !== undefined),
    miroir: false, badges: badges(s, r, c), situation: r,
  }
}

function presenterPaire(id: string, etape: Etape, intitule: string, g: Situation, d: Situation, etat: EtatVivant, c: Contexte): Presentation {
  const rg = resoudreSituation(etat, g), rd = resoudreSituation(etat, d)
  const gauche = presenterOption(g, rg, c), droite = presenterOption(d, rd, c)
  droite.miroir = gauche.illustration === droite.illustration
  return {
    id, format: 'paire', etape, intitule, gauche, droite,
    presente: { gauche: { type: rg.type, ambiance: rg.ambiance as Niveau }, droite: { type: rd.type, ambiance: rd.ambiance as Niveau } },
  }
}

function conditionRemplie(q: Question, reponses: Reponse[]): boolean {
  if (!q.condition) return true
  const r = reponses.find(x => x.question === q.condition!.question)
  return !!r && (q.condition.reponses as string[]).includes(r.reponse)
}

/**
 * Prochaine paire de départage, ou null. Tournoi « roi de la colline » parmi
 * les types placés au plus haut niveau partagé par au moins deux types : le
 * gagnant affronte le suivant. C'est l'activité préférée qui compte le plus
 * pour la suite (elle porte les arbitrages), d'où ce format.
 */
function prochainDepartage(q: QuestionDepartage, etat: EtatVivant, reponses: Reponse[], c: Contexte): Presentation | null {
  const niveau = q.niveaux.find(n => TYPES.filter(t => etat.niveaux[t.cle] === n).length >= 2)
  if (!niveau) return null
  const candidats = TYPES.map(t => t.cle).filter(cle => etat.niveaux[cle] === niveau)
  const faites = reponses.filter(r => estDepartage(r.question))
  if (faites.length >= q.max || faites.length + 1 >= candidats.length) return null
  let champion = candidats[0]
  for (const r of faites) {
    if (r.reponse === 'gauche' && r.presente?.gauche) champion = r.presente.gauche.type
    if (r.reponse === 'droite' && r.presente?.droite) champion = r.presente.droite.type
  }
  const challenger = candidats[faites.length + 1]
  // Le champion change de côté à chaque paire, pour ne pas favoriser un côté.
  const [g, d] = faites.length % 2 === 0 ? [champion, challenger] : [challenger, champion]
  const presentation = presenterPaire(`${q.id}-${faites.length + 1}`, q.etape, q.intitule,
    { ...SITUATION_DEPARTAGE, type: { cle: g } }, { ...SITUATION_DEPARTAGE, type: { cle: d } }, etat, c)
  return presentation
}

/** La question suivante, ou null si le parcours est terminé. */
export function prochaineQuestion(depart: ProfilDepart, reponses: Reponse[]): Presentation | null {
  const etat = etatVivant(depart, reponses)
  const c = contexteDe(depart)
  const repondues = new Set(reponses.map(r => r.question))
  for (const q of QUESTIONS) {
    if (q.format === 'departage') {
      const p = prochainDepartage(q, etat, reponses, c)
      if (p) return p
      continue
    }
    if (repondues.has(q.id) || !conditionRemplie(q, reponses)) continue
    if (q.format === 'carte') return presenterCarte(q)
    return presenterPaire(q.id, q.etape, q.intitule, q.gauche, q.droite, etat, c)
  }
  return null
}

function presenterCarte(q: QuestionCarte): Presentation {
  const t = TYPE_PAR_CLE.get(q.type)!
  return {
    id: q.id, format: 'carte', etape: q.etape, intitule: 'Ça te tente ?',
    option: {
      type: t.cle, texte: q.texte, illustration: t.illustration.fichier, miroir: false, badges: [],
      situation: { type: t.cle, prix: VALEURS_NEUTRES.prix, trajet: VALEURS_NEUTRES.trajet, ambiance: 3, creneau: 1, attente: 0 },
    },
  }
}
