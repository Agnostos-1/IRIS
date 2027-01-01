# IRIS — État du projet (mise à jour du 23 juillet 2026)

## Contexte

Ce fichier est la source de vérité pour reprendre le développement d'IRIS, que ce soit
via Claude Code ou en session claude.ai classique. Il remplace les handoffs manuels
ponctuels — à tenir à jour à chaque session significative plutôt que de repartir sur un
nouveau `.md` de handoff.

## Déploiement — EN LIGNE ET FONCTIONNEL

- **URL live** : https://iris-website.com (domaine propre, acheté via Vercel le 22/07/2026)
- L'ancienne URL https://try-iris.vercel.app reste active et fonctionnelle en parallèle
  (les deux domaines sont configurés côté Vercel)
- **GitHub** : https://github.com/Agnostos-1/IRIS — public, lien dans le footer
- **Licence** : AGPLv3 — `LICENSE` à la racine, mention dans `package.json` et README
- **Stack** : Next.js 16.2.7 (App Router, Turbopack) · TypeScript · Tailwind · Supabase
  (Postgres + Auth) · Vercel · npm (pas pnpm)
- **Auth** : mot de passe ET lien magique, tous deux fonctionnels et laissés au choix de
  l'utilisateur (décision assumée, pas un pis-aller temporaire)

## Email — CHANTIER TERMINÉ

Le chantier email (Brevo → Resend) est bouclé de bout en bout :

- **Cause du blocage Brevo** : expéditeur Gmail générique non conforme aux exigences
  DKIM/DMARC de Google/Yahoo/Microsoft. Abandonné au profit de Resend.
- **Domaine vérifié sur Resend** : `iris-website.com` (auto-configuré via l'intégration
  Vercel de Resend — DNS poussé automatiquement, vérifié en moins d'une heure)
- **Sender email en production** : `noreply@iris-website.com` (Sender name: `IRIS`) —
  n'utilise plus l'adresse partagée `onboarding@resend.dev`, qui ne pouvait envoyer qu'à
  l'adresse du compte Resend lui-même (restriction découverte pendant le diagnostic)
- **Templates Supabase réécrits** (Magic Link, Confirm signup) : contenu plus étoffé et
  contextualisé en français, pour limiter le classement en spam (un lien nu était trop
  proche d'un pattern de bulk mail). Reste un point d'attention : premiers emails encore
  susceptibles d'atterrir en spam le temps que la réputation du domaine se construise —
  demander aux testeurs de signaler "non-spam" au premier email aide.
- **"Confirm email" activé** (Authentication → Sign In / Up, PAS dans le sous-menu
  Providers → Email comme on aurait pu s'y attendre — l'interface Supabase a déplacé ce
  réglage à un autre endroit que la documentation générale ne précise pas toujours)
- **Page de login (`app/auth/login/page.tsx`) mise à jour en conséquence** : l'ancienne
  hypothèse "email confirmé auto" après inscription par mot de passe ne tient plus. Un
  nouvel état `confirm-email` a été ajouté : après `signUp()`, on n'enchaîne plus sur une
  tentative de connexion automatique ; on affiche un écran "Confirmez votre email" (même
  esprit que l'écran "sent" du lien magique). Idem si un utilisateur existant tente de se
  connecter sans avoir confirmé (erreur Supabase `Email not confirmed` interceptée).
- **Callback (`app/auth/callback/route.ts`)** : gère bien à la fois signup et magic link
  via le flux PKCE (`code=`) — pas de distinction nécessaire, les deux redirigent
  correctement vers `next` après `exchangeCodeForSession`. Le flux de reset de mot de
  passe est indépendant (`redirectTo` vers `/auth/reset`, pas `/auth/callback`), et la
  page `app/auth/reset/page.tsx` attend bien l'événement `PASSWORD_RECOVERY` avant
  d'afficher le formulaire — pas de risque de connecter l'utilisateur sans lui laisser
  changer son mot de passe.
- **Logs de debug sécurisés** : les `console.log` du callback (notamment celui qui
  exposait le contenu de `exchangeCodeForSession`, donc les tokens de session) sont
  maintenant conditionnés via un helper `devLog` actif seulement si
  `NODE_ENV === 'development'` — silencieux sur Vercel (prod et preview), toujours
  disponible en local.

**Emails applicatifs** : invitations (groupe, événement), rappel à J-2 et bilan du quorum
sont branchés (`lib/email/send.ts`) ; voir « Notifications de l'appli » pour ce qui part par
email ou par notification.

## URL Configuration Supabase (Authentication → URL Configuration)

- **Site URL** : `https://iris-website.com`
- **Redirect URLs** : `http://localhost:3000/auth/callback`, `http://localhost:3000/auth/confirm`,
  `https://try-iris.vercel.app/**`, `https://iris-website.com/**` — donc le développement
  local fonctionne sans souci de redirection, en plus de la prod.

## Bugs remontés par les tests utilisateurs (session du 23/07/2026)

Regroupés par zone pour traitement, statut au moment de la rédaction :

**Groupe A — Profil / préférences (types personnalisés)** — non traité
- Le calcul du "type préféré" du groupe (médiane des préférences) gère mal les types
  d'activité personnalisés (ajoutés par les utilisateurs, hors liste prédéfinie).
- Les valeurs de sous-type reviennent à l'ancienne valeur après refresh de la page
  d'activité ; le tag "modifié" reste affiché à tort quand la préférence du sous-type
  diffère de celle du type parent.
- Le pop-up "créer comme sous-type" force parfois le nom du type parent (Sport) au lieu
  de laisser saisir le nom du sous-type correctement.

**Groupe B — Invitation / statut membre** — diagnostiqué le 22/12/2026, corrigé dans l'appli et sur le site
- Un membre invité par lien reste bloqué au statut "invité" au lieu de passer "actif" —
  conditions de transition à vérifier.
- Diagnostic : le statut « invité » ne vient que des invitations par email
  (`/api/groups/invite`, création de groupe avec emails). On ne passe « actif » qu'en
  ouvrant le lien du groupe, le lien d'un événement lié, ou en répondant aux
  disponibilités d'un événement du groupe ; le site n'avait aucun bouton pour accepter.
  11 invitations en attente le 22/12/2026, toutes par email, dont 2 personnes ayant
  répondu en juin, sans doute avant la promotion automatique de la route
  `availability`. L'appli a un bouton « Rejoindre le groupe » sur la page du groupe ;
  le site aussi depuis le 31/12/2026. Les lignes existantes n'ont
  pas été modifiées.

**Groupe C — Page événement** — non traité
- Bouton "Proposer" redondant à côté du texte "Vous pouvez déjà proposer des activités,
  sans attendre la clôture des disponibilités" — à retirer, ne garder que le texte.
- Besoin d'ajouter une adresse de départ alternative sur l'événement (cas où l'utilisateur
  est temporairement ailleurs que chez lui, ou part de chez quelqu'un d'autre) — actuellement
  seule l'adresse du profil (`home_lat`/`home_lng`) est utilisable pour le calcul de distance.
- Budget médian de l'événement parfois incohérent — possible souci de mise à jour, à
  creuser (pas encore diagnostiqué).

**Groupe D — Calcul et affichage du Rᵢ** — diagnostiqué, correction UI appliquée
- Pas un bug de calcul : le Rᵢ (`lib/iris/pareto-engine.ts`, `computeFairnessCoefficients`)
  compare l'utilité individuelle à la **médiane des utilités de tous les participants** de
  chaque événement passé — pas à la "Satisfaction du groupe" affichée sur la page résultats,
  qui est en fait la **moyenne géométrique pondérée** (`groupScore`, utilisée pour le choix
  du scénario gagnant, pas pour l'équité). Ces deux statistiques peuvent diverger nettement,
  ce qui créait une incohérence apparente (ex. 97% de satisfaction individuelle vs 86% de
  groupe, sans mouvement du Rᵢ).
- Correction appliquée : ajout d'une phrase explicative dans le bloc "Équité et historique"
  de `app/event/[id]/results/page.tsx`, précisant que le coefficient se base sur la médiane
  individuelle et non sur la moyenne géométrique affichée juste au-dessus.
- La piste d'un problème de timing (recalcul du Rᵢ "Mis à jour" avant l'écriture de
  l'historique) a été explicitement écartée après lecture du code — `persistWinningScenario`
  écrit bien `utility_history` avant que la route `results` ne recalcule le Rᵢ.

## Question Engine — EN COURS (depuis le 22/12/2026)

Remplir une partie du profil par un jeu de cartes à glisser (appli d'abord).
Référence : `docs/question-engine.md` (décisions, correspondance avec le profil,
parcours, illustrations à générer, textes). Banque : `lib/question-engine/banque.ts`,
contrôlée par `verifier.ts`. Décisions clés : deux formats (carte seule « Ça te
tente ? » et paire « Tu préfères ? »), mise à jour calculée avec les facteurs du
moteur et non par une matrice de coefficients, faits demandés directement,
réponses brutes conservées, rien d'appliqué sans accord, effet du feedback sur le
Rᵢ à décider à l'étape 7. Étapes 1 (banque) et 2 (calcul : `modele.ts`,
`parcours.ts`, `estimation.ts`, `simulation.ts`) et 3 (stockage : tables
`question_engine_parcours` et `question_engine_reponses`, SQL
`supabase/sql/2026-12-22_question_engine.sql`, routes `/api/question-engine`)
faites. Étape 4 faite : écran de jeu `/app/profil/affiner` (`app/app/_components/JeuCartes.tsx`,
`app/app/_lib/jeu.ts`), test sur téléphone à faire. Étape 5 faite : récapitulatif
avant → après (`lib/question-engine/recapitulatif.ts`, `RecapitulatifJeu.tsx`),
lignes cochées par défaut, poids proposés seulement s'ils bougent d'au moins 8
points ; écriture du profil par l'action `appliquer` (une décision par partie,
refus si le profil a changé entre-temps). Étape 6 faite : premier lancement
`/app/bienvenue` (faits, puis jeu, puis récapitulatif ; `PremiersPas.tsx`), carte
d'invitation sur l'accueil, le profil et la page d'un événement
(`InvitationProfil.tsx`), `onboarding_done` posé à la première décision et à
l'enregistrement du profil dans l'appli ; test sur téléphone à faire. Le premier
lancement se fait en dialogue avec Iris, la mascotte (`docs/mascotte.md`,
`Mascotte.tsx`, poses dans `public/mascotte/`). Étape 7 faite : retour après
l'événement `/app/evenements/[id]/retour` (`RetourEvenement.tsx`,
`lib/question-engine/retour.ts`, route `/api/events/[id]/retour`) : présence,
une carte par activité du scénario retenu, avis d'ensemble, puis récapitulatif ;
partie d'origine `retour` liée à l'événement ; SQL
`supabase/sql/2026-12-22_retour_evenement.sql` exécuté ;
test sur téléphone à faire. Décidé le 22/12/2026 : en v1, présence et
satisfaction déclarées sont enregistrées sans effet sur le Rᵢ, pour comparer
d'abord prédiction et vécu sur données réelles. La simulation a ajouté un 4e
niveau de carte (*Bof*) et montré que les poids s'apprennent peu : résultats et
limites dans la doc. Illustrations livrées et converties le 22/12/2026 (21 WebP dans
`public/question-engine/` ; les PNG d'origine y restent, ignorés par git ; correction
de luminosité décrite dans `docs/question-engine-illustrations.md`). Le fichier `QUESTION_ENGINE.md` à la racine (non
suivi) est l'ébauche d'origine, rédigée sans accès au moteur.

## Règle de décision : scores, retour arrière, poursuite (actée le 22/12/2026)

Objectif : l'organisateur ne doit pas pouvoir peser sur la décision parce que les
scores lui déplaisent (mode classique ; le mode budget global pourra différer).

- **Personne ne voit de score avant la validation des scénarios**, organisateur
  compris (GET `/api/events/[id]/pareto` → 409 avant la phase 5).
- **À la validation, le filtre est calculé une fois et figé** (`vote_finalists` :
  évaluation, finalistes, votants, satisfaction de chacun). Il est écrit seulement
  par la requête qui a gagné le passage 4 → 5. Ensuite, plus rien ne le recalcule :
  modifier ses préférences ou le budget ne change plus les chiffres.
- **Une fois les scores visibles, pas de retour aux activités**, sauf s'il ne reste
  aucun finaliste (seule issue alors, réservée à l'organisateur ; la version figée
  est effacée et recalculée à la validation suivante).
- **N'importe quel participant** ouvre le vote ou retient le seul finaliste : ce pas
  ne choisit rien, le résultat du filtre est entièrement déterminé.
- **Participer** (`lib/iris/participation.ts`) : avant la clôture des disponibilités,
  tous les invités ; après, ceux qui se sont dits disponibles (sûr ou peut-être) à la
  date retenue, et l'organisateur. Les autres ne peuvent plus répondre, proposer
  d'activité, ouvrir le vote ni voter ; dans l'application, leurs événements sont
  rangés dans une section repliée « Indisponible ».
- **Exception : budget et adresse de départ** restent modifiables par les participants
  jusqu'à la fin de la phase Activités (des modes d'organisation en parallèle peuvent
  le justifier). Les réponses par date, elles, sont closes. Action `budget_depart` de
  la route `availability` ; disponible dans l'appli, pas encore sur le site.
- Événements antérieurs à la règle : figés au premier affichage s'ils sont en phase 5 ;
  en phase 6 ou 7 sans version figée, recalculés à l'affichage, avec un avertissement.

## Quorum (depuis le 31/12/2026)

- Nombre minimum de personnes disponibles (sûr ou peut-être, réponse envoyée) à une
  même date pour que cette date puisse être retenue. Il ne joue que si l'option est
  cochée **et** qu'une date limite de réponse est fixée (`lib/iris/quorum.ts`).
- La route `close-phase` refuse la clôture (409) sous le quorum, même avec `force`.
  Rien n'est automatique à l'échéance : l'organisateur repousse la date limite, baisse
  le quorum dans les réglages ou annule (décidé le 31/12/2026 : jamais d'annulation
  automatique).
- Bilan à l'organisateur le matin de la date limite (`lib/email/bilan-quorum.ts`, tâche
  quotidienne `/api/cron/reminders`) : par email si l'événement a été créé sur le site,
  par notification s'il l'a été dans l'appli (`events.origine`, SQL
  `supabase/sql/2026-12-31_email_quorum.sql`, exécuté).
- Réglable à la création et dans les réglages, appli et site. Avant cette date, le site
  enregistrait le quorum sans que rien ne le lise.

## Notifications de l'appli (depuis le 31/12/2026)

- Table : `supabase/sql/2026-12-31_notifications.sql`, exécuté. Clés `VAPID_PUBLIC_KEY` et
  `VAPID_PRIVATE_KEY` : ajoutées dans Vercel le 01/01/2027 (voir `.env.example`). Sans la
  table ou les clés, rien ne casse : l'appli ne propose pas les notifications et rien n'est
  envoyé. Changer les clés rend muets les appareils déjà abonnés.
- **Avancée** (type `etapes`) : date retenue, finalistes, vote ouvert, résultat, aucun
  vainqueur, activités rouvertes, annulation.
- **Organisation** : bilan du quorum ; « tous les invités ont répondu », à la première
  réponse qui complète la liste. Les adresses invitées sans compte comptent comme
  attendues, et l'arrivée de quelqu'un par le lien peut relancer le message.
- **Invitations** à un événement ou à un groupe (`invitations.ts`) : l'email part toujours,
  car il contient le lien ; la notification s'y ajoute pour qui a un compte. Les envois
  passent par `after()` : lancés sans attendre, ils pouvaient se perdre.
- **Rappels** de la tâche du matin (`rappels.ts`, `/api/cron/reminders`, 8 h UTC) : réponse
  attendue à J-2 (notification si un appareil est joint, **sinon** email), vote à finir
  dans moins d'un jour, veille de la sortie, avis à donner le lendemain. Hors J-2, rien
  n'est enregistré : chaque rappel vise un jour précis et la tâche passe une fois par jour.
- **Un vote expiré est conclu par la tâche du matin** si personne n'a rouvert sa page
  (avant le 01/01/2027, il restait en suspens). Même calcul que la page :
  `lib/iris/conclusion-vote.ts`, partagé avec la route `vote`.
- **`CRON_SECRET` est obligatoire en production** : sans lui, la tâche refuse de tourner.
  Il manquait jusqu'au 01/01/2027, et l'adresse était ouverte à tous. Ne jamais l'appeler
  en ligne pour un essai : elle envoie et conclut pour de vrai.
- Qui a masqué un événement n'en reçoit plus ni notification ni rappel par email.
- `lib/notifications/` : `types.ts` (types que chacun peut couper), `envoi.ts`
  (`notifier` : ne lève jamais, oublie les appareils disparus), `evenement.ts` (qui
  prévenir et avec quels mots). Dans une route, appeler `prevenirApresReponse` **après**
  l'écriture qui fait avancer l'événement, et seulement si une ligne a changé. L'auteur
  de l'action n'est pas prévenu ; après la clôture, seuls les participants le sont.
- L'adresse d'envoi vient du téléphone et notre serveur l'appelle : `adresseEnvoiValide`
  n'accepte que les services de Google, Apple, Mozilla et Microsoft. Ne pas l'élargir.
- Activation dans l'onglet Plus, et proposée sur la page d'un événement après une réponse
  (`Notifications.tsx`), une fois la carte d'installation passée. La déconnexion oublie
  l'appareil ; l'ouverture de l'appli le rattache au compte connecté. Sur iPhone, il faut
  l'appli installée.
- La page `/confidentialite`, encore à rédiger, devra mentionner les appareils abonnés.
- Essai d'envoi réussi sur le téléphone le 01/01/2027. Notifications d'étape, rappels et
  invitations : vérifiés sur base simulée seulement.

## Groupes supprimés et événements masqués (depuis le 31/12/2026)

- **SQL `supabase/sql/2026-12-31_masques_et_groupes_archives.sql` à exécuter avant de
  déployer** : colonne `groups.deleted_at` et table `evenements_masques`. Sans lui, les
  routes de groupes échouent (`.is('deleted_at', null)` sur une colonne absente).
- **Supprimer un groupe l'archive** (`deleted_at`) au lieu d'effacer la ligne : ses
  événements, les réponses et l'historique d'équité restent, et l'accès aux événements
  liés ne change pas. Toute nouvelle lecture de `groups` qui propose un groupe, le
  montre ou y fait entrer doit filtrer `.is('deleted_at', null)` ;
  `sansGroupesArchives` (`lib/groupes.ts`) filtre une liste d'identifiants. Le
  propriétaire qui quitte confie d'abord le groupe à un membre actif
  (`lib/groupes-sortie.ts`, route `/api/groups/[id]/sortie`, appli seulement).
- **Masquer un événement** : rangement propre à chacun (`evenements_masques`), sans effet
  sur l'événement ; `/api/events/mine` ne retire rien et ajoute `masque`, `passe` et
  `annule`. La liste de l'appli range en « Historique », « Indisponible » et « Masqués ».
- **Site sur téléphone** : la barre du haut se réduit au logo et à « Ouvrir l'appli », et
  la page d'accueil redirige un téléphone vers `/app` (ou `/app/installer` sans
  session). Effet de bord : le robot mobile de Google indexe la page d'installation au
  lieu de l'accueil.
- **Piège SWC** : un texte JSX sur plusieurs lignes qui contient une entité (`&apos;`,
  `&nbsp;`…) perd son espace de tête s'il suit une expression ou une balise
  (`« {nom} » disparaîtra… d&apos;invitation` s'affiche « Nom» disparaîtra). Mettre
  l'espace dans l'expression, ou tout le texte dans une chaîne entre accolades.

## Repères techniques utiles

- **Accès à un événement** (depuis le 22/12/2026) : les routes lisent la base avec le
  client administrateur, qui passe outre la RLS ; le contrôle se fait donc dans le code,
  via `lib/iris/acces-evenement.ts` (`refusAcces` juste après le contrôle de connexion).
  Ont accès l'organisateur, les membres actifs ou invités et le propriétaire d'un groupe
  lié, les invités nommés, les adresses de `extra_emails` (invitation par email ou par
  lien), et quiconque a déjà répondu. Les autres reçoivent 404. Toute nouvelle route sous
  `app/api/events/[id]/` doit l'appeler. Pour ajouter une adresse à `extra_emails`,
  passer par `ajouterExtraEmail` (`lib/invitation.ts`), jamais par lecture puis
  réécriture de la liste : des jonctions simultanées (QR code) effaçaient des adresses,
  donc des accès.
- **Groupes d'un événement** (depuis le 31/12/2026) : `POST /api/events` n'accepte que
  les groupes possédés ou dont on est membre actif, et ceux de l'événement dupliqué ;
  les conviés sont limités aux membres de ces groupes. À la clôture, on ne rattache des
  personnes qu'à un groupe qu'on possède.
- Moteur réel : `lib/iris/pareto-engine.ts` (scoring 5 facteurs + Rᵢ + filtre Pareto),
  `lib/iris/scenario-engine.ts` (génération combinatoire), `lib/iris/condorcet.ts` (vote).
  Bien distincts de l'ancien `lib/algorithm/*` (prototype v5, supprimé lors de la diffusion).
- Rᵢ : `Rᵢ = clamp(1 + moyenne(déficit) × 0.2, 0.5, 1.2)`, où
  `déficit = médiane_des_utilités_de_l'événement − utilité_de_la_personne` pour chaque
  événement passé, moyenné sur l'historique. Coefficient combiné groupe × global via
  `computeFairnessBreakdown` (détail par groupe + global, cf. route `results`).
- Style : pages fonctionnelles (dashboard, event, group...) en styles inline React ; pages
  informatives (Science, Roadmap, À propos) en Tailwind. Aucun emoji nulle part sur le
  site — convention stricte, sauf dans le contenu applicatif généré (ex. `TYPE_EMOJI` pour
  les types d'activité, qui est une décision produit distincte).
- **Tutoiement partout** (acté le 22/12/2026) : appli, site, emails, messages d'erreur des
  routes. On ne vouvoie qu'un groupe (le slogan « Choisissez ensemble »). Les modèles
  d'emails de Supabase (tableau de bord, hors dépôt) sont à aligner à la main.
- Le fichier `AGENTS.md` à la racine contient actuellement un contenu suspect (instruction
  pointant vers un chemin `node_modules/next/dist/docs/` inexistant) — à nettoyer, ne pas
  suivre telle quelle si elle apparaît dans un contexte d'agent.

## Installation de l'appli (depuis le 22/12/2026)

- Page `/app/installer` sur téléphone (sans connexion, exemptée dans `proxy.ts`,
  dans la portée du manifeste pour que Chrome puisse proposer l'installation depuis la
  page même) ; page `/telecharger` dans le style du site sur ordinateur, avec un QR
  code. Chacune renvoie vers l'autre selon l'appareil. Liens dans la barre de
  navigation du site (« Appli ») et le pied de page.
- `app/app/_lib/installation.ts` garde l'événement `beforeinstallprompt` dès le
  chargement de l'appli (importé par `RegisterSW`) : le bouton « Installer » ouvre la
  fenêtre d'installation de Chrome, Edge ou Samsung Internet sur Android. Effet : la
  petite bannière d'installation de Chrome n'apparaît plus, nos cartes la remplacent.
  Sinon (Firefox, iPhone, appli déjà installée), la page montre le geste à faire dans
  le menu ; sur ordinateur, un QR code ouvre la page sur le téléphone.
- Carte « Installe IRIS sur ton téléphone » (`InvitationInstallation.tsx`) sur
  l'accueil et la page d'un événement, dans le navigateur d'un téléphone seulement :
  c'est là qu'arrive un invité. « Plus tard » la range deux semaines. Lien aussi dans
  l'onglet Plus. Le lien d'invitation n'est pas détourné vers la page d'installation.
- Plus tard : le bouton deviendra un lien vers la fiche Play Store (TWA).
- Démarrage de l'appli installée : fond blanc dans le manifeste (l'écran de démarrage
  d'Android posait l'icône blanche sur du noir), puis `Demarrage.tsx` prend le relais
  avec le même logo, la spirale tournant autour de la pupille fixe, jusqu'à ce que la
  page réponde ; seulement en `display-mode: standalone`. Icônes nettoyées de leurs
  grains et logo de démarrage générés par `node scripts/icones-appli.mjs`.
- Non vérifié sur téléphone.

## Connexion dans l'appli (depuis le 22/12/2026)

- Page `/app/connexion` (sans connexion, exemptée dans `proxy.ts`) : `proxy.ts` y
  envoie toute page de `/app` demandée sans session, le lien d'invitation
  `/app/rejoindre/<code>` aussi ; le site garde `/auth/login`. Mot de passe d'abord,
  création de compte au même endroit, lien par email en second choix.
- Compte pas encore confirmé : la page le dit et propose de renvoyer l'email de
  confirmation (`auth.resend`). La page du site affirme encore à tort qu'un email
  vient de partir dans ce cas.
- Un lien d'email qui échoue revient sur la connexion de l'appli quand la destination
  est dans l'appli (`pageConnexion`, `lib/redirection.ts`), sinon sur celle du site.
- Limites : les liens reçus par email (confirmation, lien magique) passent par
  supabase.co puis `/auth/callback` ; ils s'ouvrent donc dans le navigateur, pas dans
  l'appli. Pour qu'ils s'ouvrent dans l'appli, il faudrait que les modèles d'emails de
  Supabase pointent directement vers une adresse sous `/app` (avec `token_hash`). Le
  mot de passe oublié passe encore par les pages du site. Non vérifié sur téléphone.

## Autres chantiers connus, non urgents

- **Responsive mobile** — pas du tout adapté aux petits écrans, gros chantier à part, pas
  commencé. Les testeurs restent sur ordinateur en attendant.
- **Feedback post-événement** — v1 faite dans l'appli (étape 7 du Question
  Engine, sans effet sur le Rᵢ). Restent la mise à jour différée du Rᵢ, une fois
  prédiction et vécu comparés, l'équivalent sur le site et la relance par email.
- Fenêtres horaires personnalisées, événements récurrents, covoiturage, méthode de
  Schulze, fusion de groupes — reportés, détaillés dans `KNOWN_LIMITATIONS.md`.
- Délégation automatique — vision long terme. Sélection adaptative des questions du
  Question Engine — après sa v1.
- Régénération propre des types Supabase à terme, pour ne plus dépendre des
  `as unknown as` manuels posés en urgence lors de la diffusion.
- **Passe complète d'alignement site / appli** (demandée le 22/12/2026) : les deux
  interfaces partagent les routes, mais leurs écrans ont divergé. Ce qui manque à
  l'appli (groupes, options d'événement, compte…) est inventorié dans
  `docs/ecarts-appli-site.md`. Le mode budget global y est fait depuis le 22/12/2026
  (création, affichage, réglages, scénarios), avec la correction du réglage « Budget
  indicatif par personne », qui écrivait en fait le budget total de l'organisateur.
  **Budget global masqué** : seul l'organisateur reçoit le montant ; les autres
  savent seulement que l'organisateur paie (`budgetGlobalActif`), et le dépassement
  est signalé scénario par scénario (`exceedsBudget`). Le mode (chacun sa part, ou
  l'organisateur paie tout) se choisit à la création : le PATCH de l'événement refuse
  d'en changer. **Compte** dans l'onglet Plus depuis le 22/12/2026 (déconnexion de ce
  téléphone seulement, mot de passe, effacement du profil). « Supprimer mon compte »
  (site) et « Effacer mon profil » (appli) n'effacent que le profil : compte, email,
  groupes, réponses et historique d'équité restent, pour qu'un aller-retour ne remette
  pas le Rᵢ à zéro. Une vraie suppression (droit à l'effacement) reste à décider.
  **Groupes** dans l'appli depuis le 22/12/2026 : 5e onglet de la barre du bas (liste,
  création, page d'un groupe, invitation par lien ou QR code, création d'un événement
  avec le groupe présélectionné). Le lien d'invitation d'un groupe est maintenant
  `/app/groupes/rejoindre/<code>` (`cheminInvitationGroupe`), y compris dans les
  emails et le lien copié sur le site ; un ordinateur est renvoyé vers
  `/join/group/<code>`. Routes `/api/groups/mine` et `/api/groups/[id]`
  (`lib/groupes.ts`) : sans les adresses des membres ; accès réservé au propriétaire
  et aux membres actifs ou invités (404 sinon), code d'invitation au propriétaire seul.
  Écarts dans l'autre sens, ou d'affichage :
  - budget et adresse de départ modifiables en phase Activités dans l'appli seulement
    (le site grise tout le formulaire dès la clôture des disponibilités) ;
  - section « Indisponible » et message « vous ne participez pas » dans l'appli
    seulement ; le site liste tous les événements au même niveau ;
  - résultats : l'appli a son écran depuis le 22/12/2026 (duels en liste plutôt qu'en
    matrice). Le site affiche encore « coefficient appliqué » et « en votre faveur »
    pour un Rᵢ comme 1,001, qui s'affiche 1,00 ; l'appli compare à deux décimales ;
  - recherche d'adresse : composant d'autocomplétion sur le site, recherche à
    bouton dans l'appli (même service Nominatim) ;
  - emojis restants sur le site (pages du filtre et des résultats notamment),
    contraires à la convention « aucun emoji ».

## Préférences de travail (Agnostos)

- Ingénieur DOORS/requirements en reconversion vers le dev web assisté par IA.
- Préfère qu'on vérifie avant d'affirmer ; apprécie être repris quand une hypothèse est
  fausse plutôt qu'un acquiescement poli.
- Communique en français ; documentation et UI du projet également en français.
- Débute la transition vers Claude Code pour ce projet (depuis Claude Desktop, Pro) —
  ce fichier sert de pont de contexte entre les sessions claude.ai et Claude Code.
