# Écarts entre l'appli et le site

Inventaire du 22/12/2026. Méthode : pour chaque page du site, les routes
appelées, les lectures directes en base, les fonctions d'action et les
sections, comparées aux écrans de l'appli (`app/app/`). C'est une lecture du
code, pas un test d'usage : un écart marqué ici est absent du code de l'appli.

À tenir à jour au fil des ajouts. Les écarts dans l'autre sens (ce que
l'appli fait et pas le site) sont listés dans CLAUDE.md, section « Passe
complète d'alignement site / appli ».

## Comportements faux dans l'appli

- **Budget global mal interprété.** Le réglage de l'organisateur
  (`ReglagesOrganisateur.tsx`) s'intitule « Budget indicatif par personne »,
  mais il écrit `budget_global`, qui est pour le moteur le **budget total payé
  par l'organisateur** (`computeParetoResult`) : un scénario est éliminé si
  coût par personne × nombre de participants dépasse ce montant (+ tolérance).
  Saisir 30 pour un groupe de 5 élimine tout scénario au-dessus de 6 € par
  personne, et fait passer l'événement en mode « l'organisateur paie tout »
  (le facteur budget de chacun change aussi). Le site ne propose ce champ, en
  modification, que pour un événement déjà créé dans ce mode. Corrigé le
  22/12/2026 : le champ n'apparaît plus que pour un événement créé dans ce
  mode, libellé « Budget total que tu prends en charge », avec le dépassement
  toléré ; le serveur refuse désormais de changer de mode après la création.
- **Thème** : après un passage en clair, l'onglet Plus montrait encore
  « Sombre » et ne permettait plus d'y revenir. Corrigé le 22/12/2026
  (`_lib/theme.ts`, choix gardé sur le téléphone).

## Fait depuis l'inventaire

- **Mode budget global** (22/12/2026) : choix à la création (« Chacun paie sa
  part » ou « Je paie pour tout le groupe » : montant total, dépassement
  toléré, montant visible ou non) ; montant affiché sur la page de
  l'événement (« Pris en charge par l'organisateur » s'il est masqué) ;
  budget personnel remplacé par une mention aux disponibilités ; réglages de
  l'organisateur ; avertissement des scénarios hors budget. Le filtre
  affichait déjà les exclusions. Au passage, le montant masqué n'est plus
  envoyé aux participants : la route de l'événement, celle des scénarios
  (plafond, remplacé par un indicateur `exceedsBudget` par scénario) et celle
  des activités (ligne brute de l'événement) le laissaient lire dans les
  réponses JSON.
- **Compte, dans l'onglet Plus** (22/12/2026) : adresse du compte,
  déconnexion de ce téléphone seulement (le site, lui, ferme toutes les
  sessions du compte), changement ou définition du mot de passe, effacement
  du profil avec choix des repreneurs. L'appli l'appelle « Effacer mon
  profil », pas « Supprimer mon compte » comme le site : le compte, les
  groupes, les réponses et l'historique d'équité restent. Corrigé au passage
  dans `/api/profile/delete` : la route refusait l'effacement dès qu'on
  possédait un groupe ou un événement sans repreneur possible (6 comptes sur
  33 le 22/12/2026), alors que le site laissait confirmer, sans message
  d'erreur ; elle acceptait aussi n'importe quel compte comme repreneur ; et
  elle laissait poids, niveau social et distance maximale tels quels.

## Manquant dans l'appli

### Groupes

- Aucun écran de groupe : liste de mes groupes, page d'un groupe (membres et
  leur statut, événements du groupe par état, coefficient d'équité dans le
  groupe, historique des votes).
- Créer un groupe en dehors de la création d'un événement (l'appli ne le
  permet qu'à cette occasion, `creerGroupe`).
- Inviter dans un groupe : par email (propriétaire, `/api/groups/invite`) et
  par lien à copier (`CopyInviteLink`).
- Rejoindre un groupe par lien : `/join/group/<code>` est une page du site,
  sans équivalent sous `/app` ; sur un téléphone où l'appli est installée, le
  lien s'ouvre donc dans le navigateur (comme les liens d'événement avant
  `/app/rejoindre`).
- Créer un événement depuis un groupe, groupe présélectionné.

### Options à la création d'un événement

- **Quorum** : nombre minimum de participants.
- **Personnes hors groupe, par email** : `creerEvenement` sait les envoyer
  (`emailsSupplementaires`), mais aucun champ ne les saisit. Avec, sur le site,
  la proposition de les réunir dans un groupe (obligatoire sans groupe,
  suggérée sinon).
- **Choisir les membres invités** d'un groupe (en exclure certains).
- **Invitation ouverte dès la création** : l'appli envoie toujours `false`
  (modifiable ensuite dans les réglages).
- **Dupliquer un événement passé** : recherche, reprise des réglages et des
  activités (`/api/events/[id]/duplicate-source`).

### Invitation à un événement

- Inviter par email après la création (`/api/events/[id]/invite`) : l'appli
  ne propose que le lien et le code.
- Saisir un code d'invitation : sur l'accueil du site seulement ; l'appli
  renvoie vers le site (« Code à saisir sur le site »).

### Activités

- Modifier une activité proposée : l'appli permet seulement d'ajouter et de
  supprimer.
- Ajuster ses goûts pour cet événement seulement (`pref_overrides`) et lever
  une de ses contraintes pour une activité précise (`constraint_overrides`).
- Ensuite, proposition de reporter ces ajustements dans le profil
  (`/api/events/[id]/pref-sync-check`) : sans objet tant que l'appli ne
  permet pas les ajustements.
- Suggestions de sous-types existants (catalogue partagé,
  `/api/activity-subtypes`) quand on propose une activité.

### Page de l'événement

- Tableau des réponses de chacun (sur le site, visible une fois qu'on a
  répondu, ou par l'organisateur) : l'appli montre le nombre de réponses par
  date, pas qui a répondu quoi.

### Liste des événements

- Le site sépare invitations en attente, en cours, à venir (date fixée) et
  historique (replié) ; l'appli affiche une liste unique, plus la section
  « Indisponible ».

### Compte et onglet Plus

- Mot de passe oublié : passe par les pages du site.
- Liens vers Méthode, Science, FAQ, Confidentialité et le formulaire de
  retour (Tally) du site.

## Sans équivalent à prévoir

- Section « Brouillons » du tableau de bord : tout événement est créé en
  phase 2 (`POST /api/events`), la section reste toujours vide.
- Graphique du filtre au survol (site) : l'appli a sa propre présentation du
  filtre, adaptée au téléphone.
