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
  - *carte seule* « Ça te tente ? » : quatre réponses, *Pas pour moi* (gauche),
    *Bof* (bas), *Ça me tente* (droite), *J'adore* (haut), bouton *Passer*. Le
    *Bof* a été ajouté à l'étape 2 ; sur cet écran, le « tirer pour rafraîchir »
    du téléphone est bloqué, puisqu'il utilise le même geste. Elle situe chaque type sur l'échelle de 0 à 100 (une paire
    seule ne donne qu'un ordre, alors que le moteur lit les notes en valeur
    absolue) ;
  - *paire* « Tu préfères ? » : on glisse vers l'option préférée ; boutons
    *Les deux me vont*, *Aucun des deux*, *Passer*.
- **Le calcul découle du moteur**, pas d'une matrice de coefficients fixés à la
  main : préférer A à B signifie, dans le modèle, que l'utilité de A dépasse
  celle de B pour cette personne. La mise à jour utilise donc les facteurs de
  `lib/iris/pareto-engine.ts` (activité, ambiance, budget, distance, horaires).
  Déterministe, sans IA, et chaque ajustement s'explique (« tu as préféré
  l'activité lointaine : la distance compte moins pour toi »). Détail : section
  *Calcul*.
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
- **Feedback après l'événement** : reprend les mêmes cartes (étape 7, ci-dessous). Effet sur le
  Rᵢ décidé le 22/12/2026 : aucun en v1. Présence et satisfaction déclarées sont
  enregistrées, le Rᵢ reste calculé sur l'utilité prédite. Si la satisfaction
  déclarée l'alimentait, déclarer une mauvaise expérience donnerait la priorité
  la fois suivante ; si la présence comptait, quelqu'un de très bien servi
  pourrait se dire absent pour éviter la baisse de son Rᵢ. On compare d'abord
  prédiction et vécu sur données réelles.

## Correspondance entre le profil et les questions

| Champ du profil | Rôle dans le moteur | Renseigné par |
|---|---|---|
| `activity_prefs[type]` (0–100, 50 si absent) | facteur Activité, en valeur absolue | cartes G1–G16 (une plage chacune), puis affinées dans leur plage par le départage D1 et les paires |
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
| `onboarding_done` | seuls les profils marqués entrent dans les propositions ; carte « profil à créer » | passé à vrai à la première décision sur un récapitulatif, ou à l'enregistrement de la page Profil |

Les poids restent normalisés à 100, les notes entre 0 et 100, `social_level`
entre 1 et 5 : les mêmes échelles que la page Profil. Toute écriture passe par
`enregistrerProfil`, qui renvoie le profil complet (la route réécrit tous les
champs).

## Parcours v1

De 30 à 36 réponses (33 en moyenne en simulation), interruptibles à tout moment
(ce qui est répondu compte) :

1. **Goûts** — 16 cartes seules, une par type racine. Chaque réponse place la
   note dans une plage : *Pas pour moi* 0–30, *Bof* 30–55, *Ça me tente* 55–80,
   *J'adore* 80–100. Une note déjà dans la plage est gardée (elle a pu être
   réglée à la main) ; sinon elle prend 15, 42, 68 ou 90. Une note de 50 compte
   comme jamais renseignée (c'est la valeur par défaut : un tiers des notes en
   base). Un type passé garde sa note.
2. **Départage** — jusqu'à 5 paires entre types du même niveau, le plus haut
   partagé par au moins deux types (*J'adore*, sinon *Ça me tente*).
3. **Arbitrages** — 9 paires, chaque poids mesuré dans au moins deux contextes.
4. **Ambiance** — AM1, puis AM2 ou AM3 selon la réponse, puis AM4 et AM5.
5. **Contrôles** — 2 questions déjà posées, côtés inversés : elles mesurent la
   constance, première brique de l'indice de confiance.

### Règles de résolution (fixées à l'étape 2, `parcours.ts`)

Tout se recalcule depuis le profil de départ et la liste des réponses : un
parcours interrompu reprend où il en était, et les mêmes réponses donnent
toujours les mêmes questions.

- *Départage* : tournoi « roi de la colline » dans l'ordre des cartes ; le
  gagnant affronte le suivant et change de côté à chaque paire. Chaque victoire
  donne +3 au gagnant et −3 au perdant, sans sortir de leur plage.
- *Activité préférée* : le type à la note la plus haute à ce stade ; à égalité,
  le premier dans l'ordre des cartes. *Deuxième* : le suivant.
- *Activité moyenne* : hors préférée et deuxième, le type dont la note est la
  plus proche de la médiane des 16 notes ; à égalité, ordre des cartes.
- *Ambiance* : AM1 à AM3 resserrent un intervalle (choisir le calme d'une paire
  1 contre 5 le borne à [1, 3], *Les deux* le ramène à [2,5, 3,5]…). L'ambiance
  estimée est le milieu de l'intervalle, ou `social_level` actuel avant AM1.
  *Idéale* : le niveau entier le plus proche (à mi-chemin, vers l'extrémité la
  plus proche). *Opposée* : 5 si l'estimation vaut 3 ou moins, sinon 1.
- *Prix* : affiché en euros, part du budget × budget déclaré (30 € par défaut,
  comme le moteur). Un prix toujours sous le budget ne dirait rien du poids du
  budget, puisque le facteur budget vaut alors 1 des deux côtés.
- *Trajet* : affiché en minutes, converti en kilomètres avec la vitesse du moyen
  de transport, comme le moteur (aller-retour).
- Les types et ambiances réellement présentés sont enregistrés avec la réponse :
  le calcul les relit tels quels, même si les règles de résolution changent.
- Une réponse inconnue (valeur corrompue, type disparu) est ignorée comme
  *Passer*.

## Calcul (étape 2)

Fichiers : `modele.ts` (utilité d'une option), `parcours.ts` (question
suivante et ce qu'elle affiche), `estimation.ts` (profil proposé),
`simulation.ts` (profils virtuels).

**Utilité d'une option.** `modele.ts` reproduit `computeUserUtility` pour une
sortie d'une seule activité : facteurs activité, ambiance, budget, distance et
horaires du moteur, mêmes poids, même combinaison. Vérifié sur 2 000 options
tirées au hasard, comparées au moteur lui-même : écart maximal 2·10⁻¹⁴. Si le
moteur change, ce contrôle dira si le jeu doit suivre.

**Estimation.** Devant deux options, on suppose que la personne choisit plus
souvent celle d'utilité la plus haute, d'autant plus nettement que l'écart est
grand (modèle logistique, netteté λ = 15). Une zone d'indifférence (±0,02
d'utilité) donne un sens à *Les deux me vont*. *Aucun des deux* et *Passer* ne
comptent pas. On retient le profil qui rend l'ensemble des réponses le plus
probable, en restant ancré au profil de départ (écarts-types a priori : 12
points de poids, 15 points de note, 1,2 niveau d'ambiance) : une réponse
isolée ou contradictoire ne déplace pas tout. Chaque note reste dans la plage
de sa carte ; les poids restent à 100. Calcul déterministe, environ 0,1 s sur
ordinateur.

**Ce qui est proposé** (rien n'est écrit à ce stade) : les poids arrondis
(somme 100), la note entière des types touchés par le jeu (carte répondue ou
type présenté dans une paire), le niveau d'ambiance de 1 à 5, et la constance
aux questions miroirs.

## Simulation (étape 2)

Des personnes virtuelles, dont on connaît les vraies préférences, répondent
au jeu selon le modèle du moteur, avec du bruit : une carte sur sept répondue
dans la plage voisine, 2 % de questions passées, et des choix plus ou moins
nets (λ = 25 « nette », λ = 10 « hésitante »). Poids tirés autour des poids
par défaut, notes uniformes de 5 à 95, ambiance de 1 à 5, budget, transport et
distance variés. Mesure principale : sur 300 paires d'options jamais posées
dans le jeu, le profil estimé désigne-t-il la même option que la vérité ?
Relancer : `simuler(200, graine)` dans `simulation.ts`.

| 200 profils | Profil par défaut | Cartes seules | Parcours complet |
|---|---|---|---|
| Choix prédits, personne nette | 73 % | 86 % | 89 % |
| Choix prédits, personne hésitante | 73 % | 86 % | 87 % |
| Écart moyen des notes (sur 100) | 22 | 9 | 9 |
| Écart moyen des poids (points), nette | 7,7 | — | 6,3 |
| Écart moyen des poids (points), hésitante | 7,8 | — | 7,6 |
| Écart d'ambiance (niveaux), nette | 0,9 | — | 0,7 |

Apport de chaque étape (personne nette) : cartes 85 % en 16 questions,
départage +0, arbitrages +2 (28 questions), ambiance +1 (32), miroirs +0.
Si l'on remplaçait par la vérité une partie du profil estimé : notes vraies
93 %, poids vrais 93 %, ambiance vraie 89 %. L'erreur restante se partage
donc entre notes et poids.

Ce que la simulation a fait changer :
- **quatre niveaux de carte au lieu de trois** : avec *Pas pour moi* /
  *Ça me tente* / *J'adore*, l'écart des notes restait à 13 points et la
  prédiction à 84 % ; le *Bof* les amène à 9 points et 89 % ;
- **netteté supposée λ = 15** plutôt que 25 : aussi bon pour les personnes
  nettes, meilleur pour les hésitantes ;
- essayé puis abandonné : des arbitrages en échelle (question suivante plus
  forte ou plus douce selon la réponse) ; aucun gain sur 400 profils, un peu
  moins bien pour les personnes hésitantes.

Limites, à garder en tête :
- les personnes virtuelles répondent selon le modèle du moteur : la simulation
  vérifie que la méthode retrouve un profil cohérent avec le moteur, pas que
  les vraies personnes répondent ainsi. Seules les réponses réelles le diront ;
- les poids s'apprennent peu : −1,4 point d'écart pour une personne nette,
  presque rien pour une hésitante, et près d'un tiers des hésitants voient leurs poids
  s'écarter de plus d'un point. D'où le seuil du récapitulatif (étape 5) : les
  poids ne sont proposés que s'ils bougent nettement ;
- deux questions miroirs ne suffisent pas à juger une personne : même avec
  deux réponses concordantes, un quart des hésitants ont des poids dégradés.
  Elles servent sur l'ensemble des joueurs ; un indice de confiance individuel
  demandera plus de redondance, dans le temps (retours après événement).

## Stockage (étape 3)

Tables créées par `supabase/sql/2026-12-22_question_engine.sql`, réservées au
serveur (RLS sans politique, aucun droit pour les navigateurs) ; logique dans
`lib/question-engine/stockage.ts`.

- `question_engine_parcours` : une ligne par partie (premier lancement ou
  « Affiner »), avec la version de la banque, une copie du profil de départ
  (préférences, poids, ambiance, budget, transport, distance), les dates de
  début et de fin, et ce qui aura été appliqué au profil (étape 5).
- `question_engine_reponses` : une ligne par réponse, dans l'ordre, avec ce qui
  a été présenté pour les paires.

Routes (connexion exigée) :
- `GET /api/question-engine` : parcours en cours et question attendue, ou rien ;
- `POST /api/question-engine` `{ origine }` : démarre, ou reprend le parcours en
  cours (un seul à la fois par personne) ;
- `GET /api/question-engine/[id]` : récapitulatif de la partie (étape 5) ;
- `POST /api/question-engine/[id]` : `{ action: 'repondre', question, reponse }`,
  `{ action: 'annuler' }` (retire la dernière réponse), `{ action: 'terminer' }`
  ou `{ action: 'appliquer', acceptes }` (étape 5).

Règles :
- le serveur recalcule la question attendue et refuse une réponse à une autre
  (409, avec la question attendue pour que l'appli se recale) ; il enregistre
  lui-même ce qui a été présenté. Un double envoi de la même réponse n'est pas
  une erreur ; deux réponses simultanées différentes : la première gagne ;
- le parcours d'une autre personne répond 404 ;
- si la banque change pendant un parcours, celui-ci ne peut plus continuer : un
  nouveau démarrage le clôt (réponses gardées) et en ouvre un neuf ;
- « Supprimer mon compte » (qui réinitialise le profil) efface aussi les
  parcours et leurs réponses : ils révèlent les goûts, et ne jouent pas sur
  le Rᵢ.

Contrôlé sur une base simulée avec les mêmes contraintes : démarrages et
réponses simultanés, parcours complet rejoué à l'identique, annulation,
clôture, banque changée, réinitialisation. Puis sur la vraie base, avec un
compte de test, le 22/12/2026 : index et clés effectifs, valeur interdite
refusée, clé publique des navigateurs refusée en lecture comme en écriture,
effacement en cascade ; tout a été supprimé ensuite.

## Écran de jeu (étape 4)

Page `/app/profil/affiner` de l'appli (`app/app/_components/JeuCartes.tsx`,
logique dans `app/app/_lib/jeu.ts`). La partie y est toujours une partie
« Affiner » ; le premier lancement a sa page, `/app/bienvenue` (étape 6). L'écran occupe tout
l'écran : barre d'onglets masquée, rafraîchissement par glissement désactivé
(il entrerait en conflit avec le geste *Bof*).

Gestes, chacun doublé d'un bouton :
- carte seule : gauche *Pas pour moi*, bas *Bof*, droite *Ça me tente*, haut
  *J'adore* ; la carte part au-delà d'un seuil (110 px au plus) ou sur un geste
  vif, sinon elle revient. Bouton *Passer* en dessous ;
- paire : glisser vers l'option préférée, ou la toucher ; boutons *Les deux me
  vont*, *Aucun des deux*, *Passer* ;
- au clavier : flèches, et retour arrière pour annuler.

En tête : quitter, progression en cinq segments (un par étape du parcours,
celui des goûts deux fois plus long) et annulation de la dernière réponse.

Fluidité : la carte suivante est calculée sur le téléphone, avec le même code
que le serveur, à partir du profil de départ et des réponses que les routes
renvoient. Elle s'affiche donc sans attendre le réseau. Les envois partent en
file, un à la fois, et chaque réponse du serveur est comparée à l'état attendu.
Au moindre écart (coupure malgré un second essai, refus, partie close ailleurs,
banque changée), l'appli reprend l'état du serveur et prévient que les
dernières réponses vont être redemandées. Quitter attend la fin des envois
(1,5 s au plus) ; la partie reprend ensuite là où elle en était.

En fin de parcours, l'écran passe au récapitulatif (étape 5). En cours de
partie, dès qu'une réponse est donnée, la croix propose de voir tout de suite ce
que les réponses changent, de reprendre plus tard ou de continuer.

Le jeu tutoie, comme toute l'interface depuis le 22/12/2026.

Illustrations : `public/question-engine/<nom>.webp`, les 21 en place depuis le
22/12/2026. Si un fichier manquait, la carte afficherait un fond teinté avec le
nom du type.

Contrôlé dans le navigateur en taille téléphone, avec un faux serveur :
parcours complet (34 réponses), quatre gestes, boutons, clavier, annulation,
reprise après rechargement, serveur lent (1,5 s par appel), coupure sur une
réponse alors que la suivante était déjà partie, thèmes clair et sombre. Le
test des routes vérifie que la question calculée sur le téléphone est celle du
serveur à chacun des 36 pas d'un parcours. Reste le test sur un vrai téléphone.

## Récapitulatif et écriture du profil (étape 5)

Calcul dans `lib/question-engine/recapitulatif.ts`, écran dans
`app/app/_components/RecapitulatifJeu.tsx` (logique dans
`app/app/_lib/recapitulatif.ts`).

**Ce qui est proposé.** L'estimation part du profil copié au début de la
partie ; elle est comparée au profil tel qu'il est au moment du récapitulatif
(il a pu être réglé à la main entre-temps). Seuls les changements nets
deviennent des lignes :
- une **note** si elle bouge d'au moins 5 points, le pas du curseur de la page
  Profil (un type jamais noté compte pour 50, comme dans le moteur). Les autres
  types vus dans le jeu sont listés comme « confirmés » ;
- les **poids**, en une seule ligne (ils se partagent 100 %), si l'un d'eux
  bouge d'au moins 8 points. Mesuré en simulation sur 300 profils : sous 8
  points, appliquer l'estimation ne rapproche pas les poids de la vérité, et
  les en éloigne parfois ; de 8 à 12 points, gain net chez les personnes nettes
  (+1,7 point d'écart, +2,4 points de choix prédits), presque nul chez les
  hésitantes ; au-delà de 12, gain dans les deux cas. Les poids sont ainsi
  proposés environ deux fois sur trois, avec la mention que l'estimation est
  moins précise que celle des goûts ;
- l'**ambiance** si le niveau entier change.

Chaque ligne s'explique : réponse donnée à la carte du type (« Tu as répondu
« J'adore » »), sens des poids qui bougent d'au moins 3 points (« Le trajet
compte moins pour toi »).

**Accord.** Toutes les lignes sont cochées au départ ; la personne décoche ce
qu'elle ne veut pas garder, puis enregistre. Rien n'est écrit avant. Aucune
ligne cochée revient à « ne rien changer », décision enregistrée elle aussi.
Le même écran sert au premier lancement (titre « Ton profil, d'après tes
réponses ») et ensuite (« Ce que tes réponses changent »).

**Écriture** (`appliquer` dans `lib/question-engine/stockage.ts`, action
`appliquer` de la route d'une partie, avec pour chaque ligne gardée la valeur
affichée) :
- une seule décision par partie : la partie est d'abord réservée
  (`applique_le`), une seconde validation reçoit 409 ;
- le serveur recalcule le récapitulatif et refuse (409 ; l'appli affiche alors
  le récapitulatif à jour) si une valeur gardée n'est plus celle qu'il
  propose : on n'écrit jamais une valeur que la personne n'a pas vue ;
- le profil est écrit champ par champ (`activity_prefs` fusionné, sous-types
  gardés ; `weights` ; `social_level`), à condition que `updated_at` n'ait pas
  bougé depuis la lecture ; sinon on relit et recalcule, une fois. Les autres
  champs du profil ne sont pas touchés ;
- la colonne `applique` garde les lignes acceptées et refusées (clé, avant,
  après), et la partie est close. Une partie décidée compte comme close
  partout, même si l'écriture de sa clôture avait échoué ;
- `onboarding_done` passe à vrai à la première décision (voir *Premier
  lancement*).

Une partie arrêtée en cours de route peut être récapitulée et appliquée : ce
qui est répondu compte, le reste n'est pas posé.

Contrôlé :
- calcul : 40 parcours simulés ; tout accepter puis recalculer donne un
  récapitulatif vide ; une valeur différente de celle affichée ou une clé
  inconnue est refusée ;
- routes, sur la base simulée : profil modifié entre la lecture et
  l'enregistrement (409, rien écrit, partie ouverte), écriture concurrente du
  profil pendant l'application (rattrapée), deux validations simultanées
  (une seule passe), ligne refusée intacte, sous-type et autres champs intacts,
  arrêt après 16 cartes sans rien garder ;
- sur la vraie base, en lecture : comparaison exacte de `updated_at` (la date
  contient un « + ») ;
- dans le navigateur, en taille téléphone, avec un faux serveur qui appelle le
  vrai calcul : premier lancement complet, cases et décompte du bouton, profil
  écrit sans les lignes décochées, arrêt après 16 cartes, profil modifié
  pendant le récapitulatif, retour au jeu, annulation depuis la fin de partie,
  « Tout décocher » et fin sans changement, thèmes clair et sombre.

## Premier lancement (étape 6)

Page `/app/bienvenue` de l'appli (`app/app/bienvenue/page.tsx`,
`app/app/_components/PremiersPas.tsx`), en dialogue avec Iris, la mascotte
(`docs/mascotte.md`) : une page par question, où sa bulle réagit d'abord à la
réponse précédente. Dans cet ordre :
1. un écran d'accueil où Iris se présente et présente IRIS (durée, « tu
   valides tout à la fin ») ;
2. cinq écrans de faits : prénom ou pseudo ; adresse de départ (on peut la
   passer) ; moyen de transport et distance maximale ; budget par sortie ;
   contraintes (facultatives) ;
3. une présentation des gestes ;
4. le jeu (`JeuCartes`, origine `premier_lancement`), puis son récapitulatif.

Les faits sont enregistrés à la fin du cinquième écran, avant le jeu (profil
complet par `enregistrerProfil`, `onboarding_done` laissé tel quel) : le jeu
copie le budget, le transport et la distance au démarrage pour afficher les
prix et les trajets. Quand le profil n'en a pas, les valeurs proposées sont
celles du moteur (transports en commun, 15 km, 30 €). « Plus tard » ramène à la
page d'origine sans rien écrire. Une partie déjà commencée reprend directement
au jeu.

`?retour=` donne la page où revenir à la fin ou en quittant. Seul un chemin de
l'appli est accepté (`/app/…`, sauf `/app/bienvenue`), sinon `/app/evenements`.
Le proxy garde désormais les paramètres dans `next` quand il renvoie vers la
connexion : la page de retour survit à une session expirée.

**Profil rempli.** `onboarding_done` sert au moteur : seuls les profils marqués
entrent dans le calcul des propositions, et l'organisateur est prévenu des
profils incomplets. Il passe à vrai :
- à la première décision sur un récapitulatif, quelle que soit l'origine de la
  partie et même si rien n'est gardé (le serveur, dans `appliquer`) ;
- à l'enregistrement de la page Profil, sur le site comme dans l'appli. L'appli
  ne le faisait pas : sur 33 comptes au 22/12/2026, 5 avaient des préférences
  sans la marque, donc étaient écartés des propositions. Ils le restent jusqu'à
  leur prochain enregistrement ou leur première partie.

**Invitation** (`app/app/_components/InvitationProfil.tsx`). Tant que le profil
n'est pas marqué, une carte « Ton profil reste à créer » mène au premier
lancement (« Reprendre (N réponses) » si une partie est en cours). Elle apparaît
sur l'accueil, sur la page Profil, et sur la page d'un événement auquel la
personne participe jusqu'à la validation des scénarios (ensuite le filtre est
figé et le profil ne compte plus pour cet événement) ; depuis un événement, le
retour se fait vers lui. C'est le chemin d'un invité, qui arrive directement sur
l'événement. Une fois le profil marqué, la page Profil montre à la place
« Affiner mes préférences » (`/app/profil/affiner`). `GET /api/question-engine`
renvoie pour cela `profilIncomplet`.

Iris présente aussi le récapitulatif du premier lancement (« Voilà ce que j'ai
compris de tes goûts ») et son écran de fin.

Fin de partie : au premier lancement, « Ton profil est prêt » et un bouton
« Continuer » vers la page d'origine ; pour « Affiner », « Profil mis à jour »
ou « C'est noté », et retour au profil.

Contrôlé :
- routes, sur la base simulée : la première décision marque le profil, même
  sans rien garder, sans toucher aux autres champs ; une décision suivante sans
  changement n'écrit plus rien ; `profilIncomplet` suit la marque ; les 30
  contrôles existants passent toujours ;
- dans le navigateur, en taille téléphone, avec un faux serveur qui appelle le
  vrai calcul : parcours complet (faits enregistrés, partie démarrée avec le
  budget, le transport et la distance saisis, récapitulatif, profil marqué,
  « Ton profil est prêt ») ; adresse passée ; reprise d'une partie interrompue
  après rechargement ; cartes d'invitation dans leurs trois états ; page Profil
  après l'extraction des contraintes dans `Choix.tsx` (contrainte enregistrée,
  marque posée, carte qui passe à « Affiner ») ; thème clair ;
- sur le serveur de développement : redirection vers la connexion avec
  `next=/app/bienvenue?retour=…` conservé ; route sans session : 401.

## Retour après l'événement (étape 7)

Une fois la sortie passée, chaque participant donne son avis en une minute,
dans l'appli (`/app/evenements/[id]/retour`, `RetourEvenement.tsx`) :
1. « Tu y étais ? » (Oui / Non), présenté par Iris ;
2. une carte par activité du scénario retenu, avec les gestes du jeu et quatre
   niveaux renommés pour l'après-coup : *Pas aimé*, *Bof*, *Bien*, *Génial*
   (`non`, `bof`, `oui`, `adore`), et *Passer* ;
3. « Et la sortie dans l'ensemble ? », mêmes quatre niveaux, en boutons ;
4. le récapitulatif ligne par ligne, puis un remerciement.

Absent : rien d'autre n'est demandé ; « Terminer » clôt le retour.

**Quand.** Événement conclu (phase 7), non annulé, avec un scénario retenu ; la
personne y participait (`lib/iris/participation.ts`) ; la fenêtre horaire de
la sortie est close, à l'heure de Paris (minuit si elle est inconnue). La
route `/api/events/[id]/retour` en décide (GET : statut ; POST : ouvrir ou
reprendre). Les réponses, le récapitulatif et sa validation passent ensuite par
les routes de la partie, comme le jeu.

**Où.** Une carte « Comment s'est passée la sortie ? » sur la page de
l'événement (sans limite de durée), et sur l'accueil pour les sorties des 30
derniers jours (deux au plus). La liste des événements signale aussi « Donne
ton avis sur la sortie ». Aucun email : les emails applicatifs ne sont pas
branchés.

**Stockage.** Une partie de plus dans `question_engine_parcours`, d'origine
`retour`, liée à l'événement (`event_id`), une seule par personne et par
événement (SQL `supabase/sql/2026-12-22_retour_evenement.sql`). Les activités
sont figées au départ dans `depart.retour` (nom, type, type parent lu dans
`activities`) : la suite des questions n'en dépend plus ensuite. Un retour en
cours ne compte pas comme partie du jeu en cours : il n'empêche pas de jouer,
et réciproquement. Questions : `R-presence`, `R-activite-1`…, `R-global`.

**Effet sur le profil.** Chaque activité notée agit comme une carte du jeu sur
la note de son type : gardée si elle est déjà dans la plage de la réponse,
sinon remplacée par la valeur type de la plage (*Pas aimé* 15, *Bof* 42,
*Bien* 68, *Génial* 90). Le type noté est celui que lit le moteur : un type du
jeu, un sous-type (Karting) ou un type personnalisé. À défaut de note propre,
celle du type parent sert de point de départ, comme dans le moteur. Deux
activités du même type donnent une seule ligne, la seconde réponse partant de
la première. Ni poids, ni ambiance. Rien n'est écrit sans accord ; un retour ne
marque pas le profil comme rempli. Le vécu ne pèse pas plus qu'une réponse au
jeu en v1 : à revoir avec les données.

**Rᵢ.** Aucun effet en v1 (décision ci-dessus). La présence et la note
d'ensemble sont seulement enregistrées, pour comparer prédiction et vécu.

**Illustrations.** Celle du type, ou du type parent pour un sous-type (le
karting montre l'illustration du sport) ; un type personnalisé sans parent
affiche son nom sur fond teinté.

Contrôlé :
- module pur et routes, sur la base simulée (17 contrôles) : suite des
  questions ; plages et types parents ; heure de Paris ; refus (sans accès,
  non participant, sortie à venir, annulée, pas conclue) ; une seule ouverture
  sur dix simultanées ; indépendance avec le jeu ; réponses invalides ou hors
  ordre ; écriture des seules lignes acceptées, profil non marqué ; absent ;
  retour d'autrui introuvable ; statuts de la liste des événements, y compris
  avant le SQL (colonne absente : liste affichée sans statut) ; les 30
  contrôles existants passent toujours ;
- dans le navigateur, en taille téléphone, avec un faux serveur qui appelle le
  vrai calcul : parcours complet (glisser, boutons, clavier, annulation,
  récapitulatif, ligne décochée non écrite) ; absent ; petit écran et thème
  clair ; jeu inchangé après l'extraction des boutons ; cartes d'invitation.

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

- Netteté λ et zone d'indifférence : à recaler sur les premières réponses
  réelles, par la même méthode appliquée à l'ensemble des joueurs (les miroirs
  seuls distinguent mal une personne nette d'une hésitante : 55 % contre 52 %
  de concordance en simulation, 94 % sans aucun bruit).
- *Aucun des deux* ne compte pas dans la v1. Il pourrait signaler deux options
  sous un seuil acceptable, donc abaisser les deux notes : à voir sur données
  réelles.
- Départage : aucun gain mesurable sur la prédiction ; il sert seulement à bien
  choisir l'activité préférée des arbitrages. À garder, raccourcir ou retirer
  selon les données réelles.
- Récapitulatif : lignes cochées par défaut, y compris pour « Affiner ». Une
  validation explicite de chaque ligne serait plus stricte mais fastidieuse
  (souvent plus de quinze lignes). À revoir si les retours le demandent.
- Seuils du récapitulatif (5 points pour une note, 8 pour les poids) : à
  recaler sur les réponses réelles, comme λ.
- Une partie dont les questions ont changé (« périmée ») ne propose pas de
  récapitulatif : ses réponses restent en base sans être appliquées.
- Ambiance : si AM1 reçoit *Les deux*, l'intervalle est [2,5, 3,5] sans
  affinage par AM2 ou AM3 ; s'il reçoit *Aucun des deux* ou *Passer*, AM4 et
  AM5 partent de `social_level` actuel.
- Sous-types et types personnalisés : hors v1, le moteur reprend déjà la note du
  type parent. Les données sont à nettoyer avant de les intégrer (doublons,
  emoji dans une clé, sous-type « Sport » rangé sous Sport).
- Premier lancement : « Plus tard » n'entraîne aucune relance hors des cartes
  d'invitation. À revoir si beaucoup de profils restent vides.
- La page Profil de l'appli marque le profil comme rempli dès un enregistrement,
  comme celle du site, même si seul le prénom a changé.
- Les vitesses affichées dans la page Profil de l'appli (transports ~20 km/h,
  voiture ~30 km/h) diffèrent de celles du moteur (22 et 35 km/h).
- Retour après l'événement : le vécu pèse comme une carte du jeu. Lui donner
  plus de poids, ou en tirer les poids des critères, attend les données réelles.
  Le retour n'est pas encore sur le site, ni relancé par email.

## Étapes de travail

1. Banque de questions et correspondance avec le profil — *fait*.
2. Moteur de mise à jour et simulation par profils virtuels — *fait*.
3. Stockage des réponses (table dédiée, SQL à exécuter) et route protégée — *fait*.
4. Écran de glisser dans l'appli, textes provisoires, boutons équivalents — *fait*
   (test sur téléphone à faire).
5. Récapitulatif « avant → après » et écriture du profil — *fait*.
6. Branchement : premier lancement (faits, puis jeu, puis récapitulatif) et
   bouton « Affiner mes préférences » dans le profil — *fait* (test sur
   téléphone à faire).
7. Retour après l'événement, avec les mêmes cartes ; aucun effet sur le Rᵢ en
   v1 — *fait* (SQL à exécuter, test sur téléphone à faire).

Ensuite : équivalent sur le site, sélection adaptative des questions.
