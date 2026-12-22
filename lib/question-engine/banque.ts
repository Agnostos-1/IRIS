// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import type { Niveau, Question, QuestionPaire } from './types'

/**
 * Banque de questions du Question Engine, version 1.
 *
 * Tous les textes sont provisoires : ils décrivent ce que montrera chaque
 * carte en attendant les illustrations. Règles de rédaction, pour que la
 * réponse dise quelque chose d'interprétable :
 *  — une paire ne diffère que sur un ou deux attributs (type, prix, trajet,
 *    ambiance, créneau, attente) ; le reste est identique des deux côtés ;
 *  — l'option « attendue » change de côté d'une question à l'autre, pour ne
 *    pas récompenser le réflexe de toujours glisser du même côté ;
 *  — chaque poids est mesuré au moins deux fois, dans des contextes
 *    différents : c'est la redondance qui permettra d'estimer la confiance ;
 *  — une question publiée ne change plus de sens : pour la modifier, on en
 *    crée une nouvelle (nouvel identifiant) et on incrémente VERSION_BANQUE.
 *    Les réponses enregistrées gardent ainsi leur signification.
 *
 * Contrôles automatiques : verifierBanque (./verifier.ts).
 */

export const VERSION_BANQUE = 1

/**
 * Réponse à une carte seule : une plage de notes, et une note de départ.
 *
 * La réponse dit dans quelle plage se trouve la note, pas sa valeur exacte.
 * Une note déjà dans la plage est donc gardée (elle a pu être réglée finement
 * à la main) ; sinon, elle prend la valeur de départ. Les paires l'affinent
 * ensuite, sans la sortir de sa plage. Une note de 50 compte comme jamais
 * renseignée : c'est la valeur par défaut (un tiers des notes en base).
 * Plages contiguës de 0 à 100, contrôlées par verifierBanque.
 */
export const BANDES_CARTE = { non: [0, 30], bof: [30, 55], oui: [55, 80], adore: [80, 100] } as const
export const VALEURS_CARTE = { non: 15, bof: 42, oui: 68, adore: 90 } as const

/**
 * Valeurs prises par un attribut absent d'une situation. Identiques des deux
 * côtés d'une paire, elles ne pèsent pas dans le choix : prix sous le budget,
 * trajet court, ambiance idéale, sortie entière dans le créneau, sans attente.
 */
export const VALEURS_NEUTRES = { prix: 0.7, trajet: 15, ambiance: 'ideale', creneau: 1, attente: 0 } as const

/** Ambiance dans les phrases (« ambiance festive ») : accordée, contrairement aux libellés du profil. */
export const AMBIANCES_TEXTE: Record<Niveau, string> = { 1: 'calme', 2: 'cosy', 3: 'équilibrée', 4: 'vivante', 5: 'festive' }

/**
 * Le texte d'une option met une majuscule à la première lettre : les noms de
 * type commencent par un article en minuscule (« un escape game »).
 */

export interface Illustration {
  /** Fichier attendu sous public/question-engine/. */
  fichier: string
  /** Ce que l'image doit montrer : sert de consigne de génération et de texte alternatif. */
  contenu: string
}

export interface TypeQuestionnaire {
  /** Clé de activity_prefs, identique à TYPES_ACTIVITE_PAR_DEFAUT. */
  cle: string
  /** Nom avec article, pour les phrases : « un escape game, à 45 min ». */
  nom: string
  /** Texte provisoire de la carte « Ça te tente ? ». */
  texte: string
  illustration: Illustration
}

/** Les seize types racine, dans l'ordre de passage des cartes (alterné : dedans, dehors, calme, animé). */
export const TYPES: TypeQuestionnaire[] = [
  { cle: 'Restaurant', nom: 'un restaurant',
    texte: 'Un repas au restaurant, assis à plusieurs autour d\u2019une table.',
    illustration: { fichier: 'restaurant.webp', contenu: 'Quatre amis attablés dans un restaurant, plats partagés, lumière chaude.' } },
  { cle: 'Escape Game', nom: 'un escape game',
    texte: 'Une heure en équipe pour sortir d\u2019une pièce en résolvant des énigmes.',
    illustration: { fichier: 'escape-game.webp', contenu: 'Un petit groupe penché sur un coffre à cadenas, dans une pièce décorée façon mystère.' } },
  { cle: 'Randonnée', nom: 'une randonnée',
    texte: 'Une randonnée ou une balade nature : forêt, sentier, grand air.',
    illustration: { fichier: 'randonnee.webp', contenu: 'Trois marcheurs sur un sentier de forêt, sacs à dos, vue dégagée au loin.' } },
  { cle: 'Cinéma', nom: 'une séance de cinéma',
    texte: 'Un film sur grand écran, puis on en parle en sortant.',
    illustration: { fichier: 'cinema.webp', contenu: 'Une rangée de spectateurs de dos face à un grand écran lumineux, salle sombre.' } },
  { cle: 'Soirée', nom: 'une soirée dans un bar',
    texte: 'Un verre dans un bar, de la musique, on discute.',
    illustration: { fichier: 'soiree.webp', contenu: 'Un groupe d\u2019amis debout autour d\u2019une table haute dans un bar, verres à la main.' } },
  { cle: 'Musée', nom: 'un musée',
    texte: 'Un musée ou une exposition : œuvres, objets, exposition temporaire.',
    illustration: { fichier: 'musee.webp', contenu: 'Deux visiteurs devant de grands tableaux dans une salle de musée claire.' } },
  { cle: 'Sport', nom: 'une activité sportive',
    texte: 'Bouger ensemble : sport collectif, vélo, escalade, à son rythme ou en compétition.',
    illustration: { fichier: 'sport.webp', contenu: 'Un groupe qui joue au volley sur une pelouse, en mouvement, ambiance joyeuse.' } },
  { cle: 'Karaoké', nom: 'un karaoké',
    texte: 'Chanter à tour de rôle, en salle privée ou dans un bar.',
    illustration: { fichier: 'karaoke.webp', contenu: 'Une personne chante au micro, les autres rient sur une banquette, lumières colorées.' } },
  { cle: 'Détente', nom: 'un moment de détente',
    texte: 'Spa, hammam ou massage : une sortie pour souffler.',
    illustration: { fichier: 'detente.webp', contenu: 'Bassin calme d\u2019un spa, peignoirs, bougies, lumière tamisée.' } },
  { cle: 'Jeux', nom: 'une partie de jeux',
    texte: 'Bowling, billard, laser game ou salle de jeux.',
    illustration: { fichier: 'jeux.webp', contenu: 'Une boule de bowling lancée vers les quilles, le groupe qui encourage derrière.' } },
  { cle: 'Visite', nom: 'une visite guidée',
    texte: 'Un quartier, un monument ou un lieu insolite, raconté par un guide.',
    illustration: { fichier: 'visite.webp', contenu: 'Un guide qui montre une façade ancienne à un petit groupe dans une rue pavée.' } },
  { cle: 'Spectacle', nom: 'un spectacle',
    texte: 'Théâtre, humour ou concert : un spectacle vivant.',
    illustration: { fichier: 'spectacle.webp', contenu: 'Une scène éclairée vue depuis le public, silhouettes de spectateurs au premier plan.' } },
  { cle: 'Atelier', nom: 'un atelier créatif',
    texte: 'Poterie, peinture, couture : on repart avec ce qu\u2019on a fait.',
    illustration: { fichier: 'atelier.webp', contenu: 'Mains qui façonnent de l\u2019argile sur un tour de potier, établi en bois.' } },
  { cle: 'Gastronomie', nom: 'une dégustation',
    texte: 'Vins, fromages, chocolats ou cours de cuisine.',
    illustration: { fichier: 'gastronomie.webp', contenu: 'Une planche de fromages et des verres de vin sur un comptoir, mains qui se servent.' } },
  { cle: 'Pique-nique', nom: 'un pique-nique',
    texte: 'Chacun apporte quelque chose, dans un parc ou au bord de l\u2019eau.',
    illustration: { fichier: 'pique-nique.webp', contenu: 'Une nappe dans l\u2019herbe, paniers et boissons, un groupe assis au soleil.' } },
  { cle: 'Shopping', nom: 'une après-midi shopping',
    texte: 'Flâner dans les boutiques, un marché ou une brocante.',
    illustration: { fichier: 'shopping.webp', contenu: 'Deux amis qui fouillent un étal de brocante dans une rue animée.' } },
]

/** Illustrations propres à une ambiance ; à défaut, la carte prend celle du type. */
export const VARIANTES_AMBIANCE: (Illustration & { type: string; ambiance: Niveau })[] = [
  { type: 'Restaurant', ambiance: 1, fichier: 'restaurant-calme.webp', contenu: 'Petite salle de restaurant feutrée, deux ou trois tables, conversation à voix basse.' },
  { type: 'Restaurant', ambiance: 5, fichier: 'restaurant-anime.webp', contenu: 'Grande tablée bruyante dans une brasserie pleine, rires, serveurs qui passent.' },
  { type: 'Soirée', ambiance: 1, fichier: 'soiree-calme.webp', contenu: 'Bar presque vide, fauteuils, lumière douce, deux personnes qui discutent.' },
  { type: 'Soirée', ambiance: 3, fichier: 'soiree-ambiance.webp', contenu: 'Bar animé mais pas bondé, musique en fond, groupes autour des tables.' },
  { type: 'Soirée', ambiance: 5, fichier: 'soiree-festive.webp', contenu: 'Soirée dansante, piste pleine, lumières de couleur, musique forte.' },
]

/** Une paire et son miroir : mêmes options, côtés inversés. */
function miroir(q: QuestionPaire, id: string): QuestionPaire {
  return {
    id, format: 'paire', etape: 'controles', intitule: q.intitule, mesure: q.mesure,
    gauche: q.droite, droite: q.gauche, controle: q.id,
    note: `Miroir de ${q.id} : la même question, côtés inversés, en fin de parcours. Mesure la constance.`,
  }
}

// ─── Étape 3 : arbitrages entre critères (poids) ─────────────────────────────

const ARBITRAGES: QuestionPaire[] = [
  { id: 'AR1', format: 'paire', etape: 'arbitrages', intitule: 'Tu préfères ?',
    mesure: ['poids:activity', 'poids:distance'],
    gauche: { type: { rang: 'prefere' }, trajet: 45, texte: '{activite}, à 45 min de chez toi' },
    droite: { type: { rang: 'moyen' }, trajet: 10, texte: '{activite}, à 10 min de chez toi' },
    note: 'Activité préférée loin contre activité moyenne proche : le type compte-t-il plus que la distance ?' },
  { id: 'AR2', format: 'paire', etape: 'arbitrages', intitule: 'Pour ta sortie préférée, tu choisis :',
    mesure: ['poids:budget', 'poids:distance'],
    gauche: { type: { rang: 'prefere' }, prix: 1.5, trajet: 10, texte: '{activite} à 10 min, mais plus cher que ton budget' },
    droite: { type: { rang: 'prefere' }, prix: 0.8, trajet: 40, texte: '{activite} dans ton budget, mais à 40 min' },
    note: 'Même activité des deux côtés : seul l\u2019arbitrage prix contre trajet joue.' },
  { id: 'AR3', format: 'paire', etape: 'arbitrages', intitule: 'Tu préfères ?',
    mesure: ['poids:activity', 'poids:budget'],
    gauche: { type: { rang: 'moyen' }, prix: 0.7, texte: '{activite}, dans ton budget' },
    droite: { type: { rang: 'prefere' }, prix: 1.6, texte: '{activite}, nettement au-dessus de ton budget' },
    note: 'Le type contre le prix, avec un fort dépassement.' },
  { id: 'AR4', format: 'paire', etape: 'arbitrages', intitule: 'Tu préfères ?',
    mesure: ['poids:activity', 'poids:schedule'],
    gauche: { type: { rang: 'prefere' }, creneau: 0.6, texte: '{activite}, mais tu dois partir avant la fin' },
    droite: { type: { rang: 'moyen' }, creneau: 1, texte: '{activite}, en entier dans ton créneau' },
    note: 'Le poids des horaires mesure le fait de tenir dans son créneau, pas l\u2019heure de la journée.' },
  { id: 'AR5', format: 'paire', etape: 'arbitrages', intitule: 'Tu préfères ?',
    mesure: ['poids:activity', 'poids:distance'],
    gauche: { type: { rang: 'moyen' }, trajet: 10, texte: '{activite}, à 10 min de chez toi' },
    droite: { type: { rang: 'prefere' }, trajet: 25, texte: '{activite}, à 25 min de chez toi' },
    note: 'Comme AR1 avec un écart plus faible : les deux réponses encadrent le poids de la distance.' },
  { id: 'AR6', format: 'paire', etape: 'arbitrages', intitule: 'Tu préfères ?',
    mesure: ['poids:activity', 'poids:budget'],
    gauche: { type: { rang: 'prefere' }, prix: 1.25, texte: '{activite}, un peu au-dessus de ton budget' },
    droite: { type: { rang: 'moyen' }, prix: 0.8, texte: '{activite}, dans ton budget' },
    note: 'Comme AR3 avec un dépassement modéré : encadre le poids du budget.' },
  { id: 'AR7', format: 'paire', etape: 'arbitrages', intitule: 'Pour ta sortie préférée, tu choisis :',
    mesure: ['poids:budget', 'poids:distance'],
    gauche: { type: { rang: 'prefere' }, prix: 0.8, trajet: 25, texte: '{activite} dans ton budget, à 25 min' },
    droite: { type: { rang: 'prefere' }, prix: 1.2, trajet: 10, texte: '{activite} un peu plus cher, à 10 min' },
    note: 'Comme AR2 avec des écarts plus faibles.' },
  { id: 'AR8', format: 'paire', etape: 'arbitrages', intitule: 'Tu préfères ?',
    mesure: ['poids:activity', 'poids:schedule'],
    gauche: { type: { rang: 'moyen' }, attente: 0, texte: '{activite}, on commence dès l\u2019arrivée' },
    droite: { type: { rang: 'prefere' }, attente: 60, texte: '{activite}, après 1 h d\u2019attente sur place' },
    note: 'L\u2019attente entre deux étapes pèse aussi dans le critère horaires.' },
  { id: 'AR9', format: 'paire', etape: 'arbitrages', intitule: 'Pour ta sortie préférée, tu choisis :',
    mesure: ['poids:schedule', 'poids:distance'],
    gauche: { type: { rang: 'prefere' }, trajet: 35, creneau: 1, texte: '{activite} à 35 min, en entier dans ton créneau' },
    droite: { type: { rang: 'prefere' }, trajet: 10, creneau: 0.75, texte: '{activite} à 10 min, mais tu pars avant la fin' },
    note: 'Horaires contre distance, sans écart de type.' },
]

// ─── Étape 4 : ambiance (social_level) et poids de l'ambiance ────────────────

const AMBIANCE: QuestionPaire[] = [
  { id: 'AM1', format: 'paire', etape: 'ambiance', intitule: 'Pour un repas, tu préfères :',
    mesure: ['ambiance'],
    gauche: { type: { cle: 'Restaurant' }, ambiance: 1, texte: 'Un petit restaurant calme, où l\u2019on s\u2019entend parler' },
    droite: { type: { cle: 'Restaurant' }, ambiance: 5, texte: 'Une grande tablée animée, musique et brouhaha' },
    note: 'Premier partage de l\u2019échelle en son milieu (3). La suite dépend de la réponse.' },
  { id: 'AM2', format: 'paire', etape: 'ambiance', intitule: 'Et pour un verre ?',
    mesure: ['ambiance'], condition: { question: 'AM1', reponses: ['gauche'] },
    gauche: { type: { cle: 'Soirée' }, ambiance: 3, texte: 'Un bar d\u2019ambiance, musique en fond' },
    droite: { type: { cle: 'Soirée' }, ambiance: 1, texte: 'Un bar tranquille, presque vide' },
    note: 'Côté calme : partage entre 1 et 3.' },
  { id: 'AM3', format: 'paire', etape: 'ambiance', intitule: 'Et pour un verre ?',
    mesure: ['ambiance'], condition: { question: 'AM1', reponses: ['droite'] },
    gauche: { type: { cle: 'Soirée' }, ambiance: 5, texte: 'Une soirée dansante, musique forte' },
    droite: { type: { cle: 'Soirée' }, ambiance: 3, texte: 'Un bar d\u2019ambiance, musique en fond' },
    note: 'Côté animé : partage entre 3 et 5.' },
  { id: 'AM4', format: 'paire', etape: 'ambiance', intitule: 'Tu préfères ?',
    mesure: ['poids:social', 'poids:activity'],
    gauche: { type: { rang: 'prefere' }, ambiance: 'opposee', texte: '{activite}, ambiance {ambiance}' },
    droite: { type: { rang: 'moyen' }, ambiance: 'ideale', texte: '{activite}, ambiance {ambiance}' },
    note: 'Activité préférée dans l\u2019ambiance opposée contre activité moyenne dans la bonne ambiance.' },
  { id: 'AM5', format: 'paire', etape: 'ambiance', intitule: 'Tu préfères ?',
    mesure: ['poids:social', 'poids:activity'],
    gauche: { type: { rang: 'moyen' }, ambiance: 'ideale', texte: '{activite}, ambiance {ambiance}' },
    droite: { type: { rang: 'second' }, ambiance: 'opposee', texte: '{activite}, ambiance {ambiance}' },
    note: 'Comme AM4 avec la deuxième activité préférée : encadre le poids de l\u2019ambiance.' },
]

function arbitrage(id: string): QuestionPaire {
  return ARBITRAGES.find(q => q.id === id)!
}

// ─── Parcours complet ─────────────────────────────────────────────────────────

export const QUESTIONS: Question[] = [
  // Étape 1 : une carte par type, pour situer chaque note sur l'échelle.
  ...TYPES.map((t, i): Question => ({
    id: `G${i + 1}`, format: 'carte', etape: 'gouts', type: t.cle, texte: t.texte,
    mesure: [`preference:${t.cle}`],
  })),
  // Étape 2 : ordonner les types placés au même niveau.
  { id: 'D1', format: 'departage', etape: 'departage', intitule: 'Tu préfères ?', niveaux: ['adore', 'oui'], max: 5,
    note: 'Paires tirées parmi les types de même niveau, « J\u2019adore » d\u2019abord, dans l\u2019ordre des cartes.' },
  ...ARBITRAGES,
  ...AMBIANCE,
  // Étape 5 : deux questions déjà posées, côtés inversés.
  miroir(arbitrage('AR1'), 'C1'),
  miroir(arbitrage('AR2'), 'C2'),
]
