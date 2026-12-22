// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

/**
 * Question Engine — vocabulaire commun à la banque de questions, au calcul et
 * aux écrans. Voir docs/question-engine.md pour les décisions et le parcours.
 *
 * Le moteur ne lit que le profil (activity_prefs, weights, social_level…) :
 * le Question Engine n'est qu'une autre façon de le remplir. Il ne crée aucune
 * variable nouvelle.
 */

/** Les cinq critères de la pondération du profil (users.weights). */
export type Critere = 'activity' | 'schedule' | 'distance' | 'budget' | 'social'

/** Ce qu'une question renseigne, dans les termes du profil. */
export type Dimension =
  | `preference:${string}` // activity_prefs[type], de 0 à 100
  | `poids:${Critere}`     // weights[critere], somme des cinq = 100
  | 'ambiance'             // social_level, de 1 (calme) à 5 (festif)

/** Niveau d'ambiance d'une activité, même échelle que social_level. */
export type Niveau = 1 | 2 | 3 | 4 | 5

/**
 * Le type d'activité d'une situation : donné tel quel, ou désigné par sa place
 * dans les goûts déjà exprimés, pour que l'arbitrage porte sur des activités
 * qui comptent pour la personne. Les règles de résolution sont dans la
 * documentation ; le type obtenu est enregistré avec la réponse, pour que le
 * calcul reste refaisable à l'identique.
 */
export type TypeSituation =
  | { cle: string }
  | { rang: 'prefere' | 'second' | 'moyen' }

/**
 * Une option proposée. Seuls les attributs renseignés s'affichent sur la carte ;
 * les autres prennent la valeur neutre (la même des deux côtés d'une paire, ils
 * ne pèsent donc pas dans le choix).
 */
export interface Situation {
  type: TypeSituation
  /** Prix par personne, en part du budget déclaré : 1 = pile le budget, 1,5 = la moitié en plus. */
  prix?: number
  /** Trajet aller depuis chez soi, en minutes. */
  trajet?: number
  /** Ambiance de l'activité ; « ideale » et « opposee » se résolvent d'après l'ambiance estimée. */
  ambiance?: Niveau | 'ideale' | 'opposee'
  /** Part de la sortie qui tient dans le créneau de la personne : 1 = toute la sortie. */
  creneau?: number
  /** Attente sur place avant de commencer, en minutes. */
  attente?: number
  /** Texte provisoire de la carte, en attendant l'illustration. {activite} = nom du type. */
  texte: string
}

/** Étapes du parcours, dans l'ordre. */
export type Etape = 'gouts' | 'departage' | 'arbitrages' | 'ambiance' | 'controles'

/** Condition d'apparition : la question ne vient que si une question précédente a reçu l'une de ces réponses. */
export interface Condition {
  question: string
  reponses: ReponsePaire[]
}

interface QuestionCommune {
  /** Identifiant stable : une question publiée ne change plus de sens, on en crée une nouvelle. */
  id: string
  etape: Etape
  /** Ce que la question renseigne (sert au contrôle de la banque et à la confiance future). */
  mesure: Dimension[]
  condition?: Condition
  /** Pourquoi cette question existe : à garder à jour quand on la modifie. */
  note?: string
}

/** Carte seule : « Ça te tente ? », pour situer un type sur l'échelle. */
export interface QuestionCarte extends QuestionCommune {
  format: 'carte'
  type: string
  texte: string
}

/** Paire : « Tu préfères ? », chaque option d'un côté. */
export interface QuestionPaire extends QuestionCommune {
  format: 'paire'
  intitule: string
  gauche: Situation
  droite: Situation
  /** Question dont celle-ci est le miroir (côtés inversés), pour mesurer la constance des réponses. */
  controle?: string
}

/**
 * Départage : paires générées à l'exécution entre types placés au même niveau
 * par les cartes seules, pour les ordonner. Mêmes conditions des deux côtés.
 */
export interface QuestionDepartage extends Omit<QuestionCommune, 'mesure'> {
  format: 'departage'
  intitule: string
  niveaux: Exclude<ReponseCarte, 'passe'>[]
  max: number
}

export type Question = QuestionCarte | QuestionPaire | QuestionDepartage

export type ReponseCarte = 'non' | 'bof' | 'oui' | 'adore' | 'passe'
export type ReponsePaire = 'gauche' | 'droite' | 'les_deux' | 'aucun' | 'passe'

/** Ce qu'on enregistre d'une réponse : de quoi refaire le calcul à l'identique plus tard. */
export interface Reponse {
  question: string
  /** Version de la banque au moment de la réponse. */
  version: number
  reponse: ReponseCarte | ReponsePaire
  /** Types et ambiances réellement présentés, une fois les rangs résolus. */
  presente?: {
    gauche?: { type: string; ambiance?: Niveau }
    droite?: { type: string; ambiance?: Niveau }
  }
  le: string
}
