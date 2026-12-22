# Question Engine

Remplir une partie du profil par un jeu de cartes à glisser plutôt que par des
curseurs. Ce document est la référence de conception ; la banque de questions
vit dans `lib/question-engine/banque.ts` (version 1) et ses règles
sont contrôlées par `lib/question-engine/verifier.ts`.

Origine : ébauche de spécification rédigée hors du code (sans accès au moteur),
critiquée et adaptée le 22/12/2026. Le système est volontairement perfectible :
il doit pouvoir être corrigé et enrichi dans le temps, et ses résultats testés
dans la durée.

## Décisions actées (22/12/2026)

- **Le profil reste la seule source de vérité.** Le jeu ne crée aucune variable :
  il propose des valeurs pour `activity_prefs`, `weights` et `social_level`.
- **Deux formats de cartes**, chacun avec des boutons équivalents aux gestes :
  - *carte seule* « Ça te tente ? » : gauche *Pas pour moi*, droite *Ça me tente*,
    haut *J'adore*, bouton *Passer*. Elle situe chaque type sur l'échelle de 0 à
    100 (une paire seule ne donne qu'un ordre, alors que le moteur lit les notes
    en valeur absolue) ;
  - *paire* « Tu préfères ? » : on glisse vers l'option préférée ; boutons
    *Les deux me vont*, *Aucun des deux*, *Passer*.
- **Le calcul découle du moteur**, pas d'une matrice de coefficients fixés à la
  main : préférer A à B signifie, dans le modèle, que l'utilité de A dépasse
  celle de B pour cette personne. La mise à jour utilise donc les facteurs de
  `lib/iris/pareto-engine.ts` (activité, ambiance, budget, distance, horaires).
  Déterministe, sans IA, et chaque ajustement s'explique (« tu as préféré
  l'activité lointaine : la distance compte moins pour toi »). Détail à
  l'étape 2.
- **Les faits ne se devinent pas** : adresse, moyen de transport, budget,
  distance maximale et contraintes sont demandés directement, avant le jeu.
- **Les réponses brutes sont conservées** (question, réponse, types réellement
  présentés, version de la banque, date) : pour refaire le calcul quand les
  règles changent, expliquer une valeur, et plus tard estimer une confiance
  par la redondance des réponses.
- **Rien ne change sans accord** : au premier lancement, le récapitulatif final
  vaut validation ; ensuite, chaque modification est présentée « avant → après »
  et acceptée ligne par ligne.
- **L'appli d'abord** (le geste y est naturel), un équivalent sur le site une fois
  le système stable.
- **Feedback après l'événement** : réutilisera les mêmes cartes. Son effet
  éventuel sur le Rᵢ reste à décider (étape 7) : si la satisfaction déclarée
  alimente le Rᵢ, déclarer une mauvaise expérience donne la priorité la fois
  suivante.

## Correspondance entre le profil et les questions

| Champ du profil | Rôle dans le moteur | Renseigné par |
|---|---|---|
| `activity_prefs[type]` (0–100, 50 si absent) | facteur Activité, en valeur absolue | cartes G1–G16, départage D1, puis ajusté par les arbitrages |
| `weights.activity` | part du type d'activité dans l'utilité | AR1, AR3, AR4, AR5, AR6, AR8, AM4, AM5 |
| `weights.distance` | part du trajet | AR1, AR2, AR5, AR7, AR9 |
| `weights.budget` | part du prix | AR2, AR3, AR6, AR7 |
| `weights.schedule` | part du créneau tenu et de l'attente | AR4, AR8, AR9 |
| `weights.social` | part de l'ambiance | AM4, AM5 |
| `social_level` (1 calme – 5 festif) | comparé à l'ambiance de chaque activité | AM1, puis AM2 ou AM3 |
| `budget`, `distance_max` | seuil du facteur budget, échelle de la distance | question directe (avant le jeu) |
| `home_lat/lng`, `zone` | trajets | question directe |
| `transport` | vitesse des trajets | question directe |
| `hard_constraints` | exclusion d'activités | question directe |
| `onboarding_done` | bandeau « profil incomplet » | passé à vrai à la fin du premier parcours |

Les poids restent normalisés à 100, les notes entre 0 et 100, `social_level`
entre 1 et 5 : les mêmes échelles que la page Profil. Toute écriture passe par
`enregistrerProfil`, qui renvoie le profil complet (la route réécrit tous les
champs).

## Parcours v1

Au plus 36 réponses, interruptibles à tout moment (ce qui est répondu compte) :

1. **Goûts** — 16 cartes seules, une par type racine. Note de départ :
   20 (*Pas pour moi*), 70 (*Ça me tente*), 90 (*J'adore*) ; un type passé
   garde sa note actuelle (50 s'il n'en a pas).
2. **Départage** — jusqu'à 5 paires entre types de même niveau.
3. **Arbitrages** — 9 paires, chaque poids mesuré dans au moins deux contextes.
4. **Ambiance** — AM1, puis AM2 ou AM3 selon la réponse, puis AM4 et AM5.
5. **Contrôles** — 2 questions déjà posées, côtés inversés : elles mesurent la
   constance, première brique de l'indice de confiance.

### Règles de résolution (provisoires, fixées à l'étape 2)

- *Activité préférée* : le type à la note la plus haute à ce stade ; à égalité,
  le premier dans l'ordre des cartes. *Deuxième* : le suivant.
- *Activité moyenne* : le type dont la note est la plus proche de la médiane des
  notes données, hors préférée et deuxième ; à égalité, ordre des cartes.
- *Ambiance idéale* : `social_level` estimé, arrondi. *Opposée* : l'extrémité la
  plus éloignée (5 si l'idéale est 3 ou moins, sinon 1).
- *Prix* : affiché en euros, part du budget × budget déclaré (30 € par défaut,
  comme le moteur). Un prix toujours sous le budget ne dirait rien du poids du
  budget, puisque le facteur budget vaut alors 1 des deux côtés.
- *Trajet* : affiché en minutes, converti en kilomètres avec la vitesse du moyen
  de transport, comme le moteur (aller-retour).
- Les types et ambiances réellement présentés sont enregistrés avec la réponse.

## Illustrations à générer

21 images : une par type (16) et 5 variantes d'ambiance (restaurant et bar).
Liste complète, prompts, format, cadrage et esthétique :
`docs/question-engine-illustrations.md` ; gabarit de cadrage :
`docs/question-engine-gabarit.svg`.

En bref :
- une image par type, pas par paire : l'appli assemble les deux moitiés d'une
  paire et affiche prix, trajet, ambiance, créneau et attente en badges ;
- portrait 2:3, 1024 × 1536 px ; le sujet tient dans le tiers central (seul
  visible sur une moitié d'écran), le bas reste calme pour le texte ;
- illustration éditoriale à aplats, base violet nuit de l'appli, une teinte
  dominante par type tirée du spectre du logo ;
- dossier `public/question-engine/` ; en attendant, chaque carte affiche son texte
  sur un fond dégradé.

Les types personnalisés et les sous-types n'ont pas d'illustration : s'ils
entrent un jour dans le jeu, ils auront une carte de texte.

## Textes des questions

Générés depuis `banque.ts`. Tous provisoires.

### Étape 1 — Goûts (cartes seules)

- **G1** — Restaurant : « Un repas au restaurant, assis à plusieurs autour d’une table. »
- **G2** — Escape Game : « Une heure en équipe pour sortir d’une pièce en résolvant des énigmes. »
- **G3** — Randonnée : « Une randonnée ou une balade nature : forêt, sentier, grand air. »
- **G4** — Cinéma : « Un film sur grand écran, puis on en parle en sortant. »
- **G5** — Soirée : « Un verre dans un bar, de la musique, on discute. »
- **G6** — Musée : « Un musée ou une exposition : œuvres, objets, exposition temporaire. »
- **G7** — Sport : « Bouger ensemble : sport collectif, vélo, escalade, à son rythme ou en compétition. »
- **G8** — Karaoké : « Chanter à tour de rôle, en salle privée ou dans un bar. »
- **G9** — Détente : « Spa, hammam ou massage : une sortie pour souffler. »
- **G10** — Jeux : « Bowling, billard, laser game ou salle de jeux. »
- **G11** — Visite : « Un quartier, un monument ou un lieu insolite, raconté par un guide. »
- **G12** — Spectacle : « Théâtre, humour ou concert : un spectacle vivant. »
- **G13** — Atelier : « Poterie, peinture, couture : on repart avec ce qu’on a fait. »
- **G14** — Gastronomie : « Vins, fromages, chocolats ou cours de cuisine. »
- **G15** — Pique-nique : « Chacun apporte quelque chose, dans un parc ou au bord de l’eau. »
- **G16** — Shopping : « Flâner dans les boutiques, un marché ou une brocante. »

### Étape 2 — Départage

- **D1** — « Tu préfères ? » : jusqu'à 5 paires générées. Paires tirées parmi les types de même niveau, « J’adore » d’abord, dans l’ordre des cartes.

### Étape 3 — Arbitrages entre critères

- **AR1** — « Tu préfères ? »
  - Gauche : « {activite}, à 45 min de chez toi » — activité préférée, trajet 45 min
  - Droite : « {activite}, à 10 min de chez toi » — activité moyenne, trajet 10 min
  - Mesure : poids:activity, poids:distance. Activité préférée loin contre activité moyenne proche : le type compte-t-il plus que la distance ?
- **AR2** — « Pour ta sortie préférée, tu choisis : »
  - Gauche : « {activite} à 10 min, mais plus cher que ton budget » — activité préférée, prix 1,5 × budget, trajet 10 min
  - Droite : « {activite} dans ton budget, mais à 40 min » — activité préférée, prix 0,8 × budget, trajet 40 min
  - Mesure : poids:budget, poids:distance. Même activité des deux côtés : seul l’arbitrage prix contre trajet joue.
- **AR3** — « Tu préfères ? »
  - Gauche : « {activite}, dans ton budget » — activité moyenne, prix 0,7 × budget
  - Droite : « {activite}, nettement au-dessus de ton budget » — activité préférée, prix 1,6 × budget
  - Mesure : poids:activity, poids:budget. Le type contre le prix, avec un fort dépassement.
- **AR4** — « Tu préfères ? »
  - Gauche : « {activite}, mais tu dois partir avant la fin » — activité préférée, créneau 60 %
  - Droite : « {activite}, en entier dans ton créneau » — activité moyenne, créneau 100 %
  - Mesure : poids:activity, poids:schedule. Le poids des horaires mesure le fait de tenir dans son créneau, pas l’heure de la journée.
- **AR5** — « Tu préfères ? »
  - Gauche : « {activite}, à 10 min de chez toi » — activité moyenne, trajet 10 min
  - Droite : « {activite}, à 25 min de chez toi » — activité préférée, trajet 25 min
  - Mesure : poids:activity, poids:distance. Comme AR1 avec un écart plus faible : les deux réponses encadrent le poids de la distance.
- **AR6** — « Tu préfères ? »
  - Gauche : « {activite}, un peu au-dessus de ton budget » — activité préférée, prix 1,25 × budget
  - Droite : « {activite}, dans ton budget » — activité moyenne, prix 0,8 × budget
  - Mesure : poids:activity, poids:budget. Comme AR3 avec un dépassement modéré : encadre le poids du budget.
- **AR7** — « Pour ta sortie préférée, tu choisis : »
  - Gauche : « {activite} dans ton budget, à 25 min » — activité préférée, prix 0,8 × budget, trajet 25 min
  - Droite : « {activite} un peu plus cher, à 10 min » — activité préférée, prix 1,2 × budget, trajet 10 min
  - Mesure : poids:budget, poids:distance. Comme AR2 avec des écarts plus faibles.
- **AR8** — « Tu préfères ? »
  - Gauche : « {activite}, on commence dès l’arrivée » — activité moyenne, attente 0 min
  - Droite : « {activite}, après 1 h d’attente sur place » — activité préférée, attente 60 min
  - Mesure : poids:activity, poids:schedule. L’attente entre deux étapes pèse aussi dans le critère horaires.
- **AR9** — « Pour ta sortie préférée, tu choisis : »
  - Gauche : « {activite} à 35 min, en entier dans ton créneau » — activité préférée, trajet 35 min, créneau 100 %
  - Droite : « {activite} à 10 min, mais tu pars avant la fin » — activité préférée, trajet 10 min, créneau 75 %
  - Mesure : poids:schedule, poids:distance. Horaires contre distance, sans écart de type.

### Étape 4 — Ambiance

- **AM1** — « Pour un repas, tu préfères : »
  - Gauche : « Un petit restaurant calme, où l’on s’entend parler » — Restaurant, ambiance calme
  - Droite : « Une grande tablée animée, musique et brouhaha » — Restaurant, ambiance festive
  - Mesure : ambiance. Premier partage de l’échelle en son milieu (3). La suite dépend de la réponse.
- **AM2** — « Et pour un verre ? » *(si AM1 = gauche)*
  - Gauche : « Un bar d’ambiance, musique en fond » — Soirée, ambiance équilibrée
  - Droite : « Un bar tranquille, presque vide » — Soirée, ambiance calme
  - Mesure : ambiance. Côté calme : partage entre 1 et 3.
- **AM3** — « Et pour un verre ? » *(si AM1 = droite)*
  - Gauche : « Une soirée dansante, musique forte » — Soirée, ambiance festive
  - Droite : « Un bar d’ambiance, musique en fond » — Soirée, ambiance équilibrée
  - Mesure : ambiance. Côté animé : partage entre 3 et 5.
- **AM4** — « Tu préfères ? »
  - Gauche : « {activite}, ambiance {ambiance} » — activité préférée, ambiance opposée
  - Droite : « {activite}, ambiance {ambiance} » — activité moyenne, ambiance idéale
  - Mesure : poids:social, poids:activity. Activité préférée dans l’ambiance opposée contre activité moyenne dans la bonne ambiance.
- **AM5** — « Tu préfères ? »
  - Gauche : « {activite}, ambiance {ambiance} » — activité moyenne, ambiance idéale
  - Droite : « {activite}, ambiance {ambiance} » — deuxième activité préférée, ambiance opposée
  - Mesure : poids:social, poids:activity. Comme AM4 avec la deuxième activité préférée : encadre le poids de l’ambiance.

### Étape 5 — Contrôles de constance

- **C1** — « Tu préfères ? »
  - Gauche : « {activite}, à 10 min de chez toi » — activité moyenne, trajet 10 min
  - Droite : « {activite}, à 45 min de chez toi » — activité préférée, trajet 45 min
  - Mesure : poids:activity, poids:distance. Miroir de AR1 : la même question, côtés inversés, en fin de parcours. Mesure la constance.
- **C2** — « Pour ta sortie préférée, tu choisis : »
  - Gauche : « {activite} dans ton budget, mais à 40 min » — activité préférée, prix 0,8 × budget, trajet 40 min
  - Droite : « {activite} à 10 min, mais plus cher que ton budget » — activité préférée, prix 1,5 × budget, trajet 10 min
  - Mesure : poids:budget, poids:distance. Miroir de AR2 : la même question, côtés inversés, en fin de parcours. Mesure la constance.

## Questions ouvertes

- Valeurs des cartes seules (20 / 70 / 90) et pas des ajustements : à calibrer par la
  simulation de l'étape 2 (des profils virtuels répondent selon le moteur ; on
  vérifie qu'on retrouve leur profil, et en combien de réponses).
- Sens exact de *Les deux me vont* (indifférence) et *Aucun des deux* (les deux
  options sous un seuil acceptable) dans le calcul.
- Ambiance : si AM1 reçoit *Aucun des deux* ou *Les deux*, pas d'affinage par AM2
  ou AM3 dans la v1.
- Sous-types et types personnalisés : hors v1, le moteur reprend déjà la note du
  type parent. Les données sont à nettoyer avant de les intégrer (doublons,
  emoji dans une clé, sous-type « Sport » rangé sous Sport).
- Les vitesses affichées dans la page Profil de l'appli (transports ~20 km/h,
  voiture ~30 km/h) diffèrent de celles du moteur (22 et 35 km/h).

## Étapes de travail

1. Banque de questions et correspondance avec le profil — *ce document*.
2. Moteur de mise à jour et simulation par profils virtuels.
3. Stockage des réponses (table dédiée, SQL à exécuter) et route protégée.
4. Écran de glisser dans l'appli, textes provisoires, boutons équivalents.
5. Récapitulatif « avant → après » et écriture du profil.
6. Branchement : premier lancement (faits, puis jeu, puis récapitulatif) et
   bouton « Affiner mes préférences » dans le profil.
7. Feedback après l'événement, avec les mêmes cartes ; décision sur le Rᵢ.

Ensuite : équivalent sur le site, sélection adaptative des questions.
