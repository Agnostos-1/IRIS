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
- **Groupes** (22/12/2026) : onglet « Groupes » dans la barre du bas (liste,
  invitations en attente en tête), création d'un groupe, page d'un groupe
  (membres et statut, événements en cours, à venir, puis passés et hors
  participation repliés, coefficient d'équité dans le groupe, bouton pour
  créer un événement avec ce groupe présélectionné), invitation par lien,
  partage ou QR code (propriétaire), et lien de jonction sous `/app`
  (`/app/groupes/rejoindre/<code>`, renvoyé vers `/join/group/<code>` sur
  ordinateur ; l'adhésion demande une confirmation, comme sur le site). Les
  emails d'invitation et le lien copié sur le site pointent désormais vers ce
  chemin. Une personne invitée peut accepter depuis la page du groupe : le
  site n'avait alors aucun bouton pour cela (voir plus bas). Routes propres à l'appli :
  `/api/groups/mine` et `/api/groups/[id]` (`lib/groupes.ts`), sans les
  adresses email des membres, que `GET /api/groups` renvoyait à tout membre
  (corrigé le 31/12/2026, comme `duplicate-source` ; la page du groupe du
  site ne montre plus l'adresse des autres qu'au propriétaire) ;
  la liste des groupes du formulaire d'événement passe aussi par
  `/api/groups/mine`.

- **Options à la création d'un événement** (31/12/2026) : choisir qui convier
  parmi les membres des groupes (dès qu'on écarte quelqu'un, la liste est fixe
  et comprend toujours l'organisateur) ; « Les participants peuvent inviter
  aussi » ; « Reprendre un événement passé », qui remplit l'écran et copie les
  activités. La reprise ne garde que mes groupes, et ni les groupes des autres
  ni les invités par email, que le site reprend. Après la création, la page de
  l'événement s'ouvre sur le lien d'invitation (`?cree=1`) ; il reste ensuite
  au-dessus des dates tant que les disponibilités sont ouvertes. Corrigé au
  passage : `POST /api/events` copiait les activités de n'importe quel
  événement dont on connaissait l'identifiant.

- **Liste des événements rangée** (31/12/2026) : en tête, les événements en
  cours et ceux dont le retour est attendu ; dessous, trois sections repliées,
  « Historique » (sortie passée ou événement annulé), « Indisponible » et
  « Masqués ». Chaque carte a un bouton « Masquer » (ou « Remettre ») :
  rangement propre à chacun, gardé sur le serveur (table
  `evenements_masques`, route `/api/events/[id]/masquer`), sans effet sur
  l'événement ni sur les autres, avec « Annuler » pendant quelques secondes.
  `/api/events/mine` renvoie toujours tous les événements, avec en plus
  `passe`, `annule` et `masque` ; un événement masqué ne relance plus
  pour le retour sur l'accueil.
- **Quitter ou supprimer un groupe** (31/12/2026) : sur la page du groupe,
  « Refuser l'invitation » pour un invité, « Quitter le groupe » pour un
  membre, et pour le propriétaire « Quitter le groupe » (il le confie d'abord
  à un membre actif) ou « Supprimer le groupe ». Supprimer archive le groupe
  (`groups.deleted_at`) : il disparaît des listes, de sa page et des choix à
  la création ou à la clôture, son lien ne fait plus entrer, mais ses
  événements, les réponses et l'historique d'équité restent. Route
  `/api/groups/[id]/sortie` (`lib/groupes-sortie.ts`).

## Manquant dans l'appli

### Groupes

- Inviter dans un groupe par email (propriétaire, `/api/groups/invite`) :
  l'appli ne propose que le lien, comme pour les événements.
- Ni l'appli ni le site ne permettent de renommer un groupe ni d'en retirer
  un membre. Quitter et supprimer : dans l'appli depuis le 31/12/2026, pas
  sur le site (voir plus bas).

### Options à la création d'un événement

Fait le 31/12/2026 : choix des membres conviés, invitation ouverte dès la
création, reprise d'un événement passé (voir « Fait depuis l'inventaire »).
Écarts voulus :

- **Personnes hors groupe, par email** : pas de saisie d'adresses dans l'appli
  (décidé le 31/12/2026). On mise sur le lien d'invitation, et le QR code en
  complément.

Quorum : fait des deux côtés le 31/12/2026 (voir CLAUDE.md, « Quorum »).

### Invitation à un événement

- Inviter par email après la création (`/api/events/[id]/invite`) : écart
  voulu, l'appli ne propose que le lien, le QR code et le code.
- Saisir un code d'invitation : sur l'accueil du site seulement ; l'appli
  renvoie vers le site (« Code à saisir sur le site »).

### Activités

- Modifier une activité proposée : fait dans l'appli le 31/12/2026. Reste au
  site seul la coupure entre deux services (`break_start`, `break_end`), que
  l'appli affiche et conserve. Ajout, modification et retrait suivent les mêmes
  règles (`lib/iris/activites.ts`) : rien ne change une fois la liste validée,
  et il faut participer pour proposer ou modifier.
- Ajuster ses goûts pour cet événement seulement (`pref_overrides`) et lever
  une de ses contraintes pour une activité précise (`constraint_overrides`).
- Ensuite, proposition de reporter ces ajustements dans le profil
  (`/api/events/[id]/pref-sync-check`) : sans objet tant que l'appli ne
  permet pas les ajustements.

### Page de l'événement

- Tableau des réponses de chacun (sur le site, visible une fois qu'on a
  répondu, ou par l'organisateur) : l'appli montre le nombre de réponses par
  date, pas qui a répondu quoi.

### Liste des événements

- Fait le 31/12/2026 (voir « Fait depuis l'inventaire »). Le site sépare en
  plus les invitations en attente et les événements à venir (date fixée) ;
  l'appli les garde dans la liste du haut, avec leur étape.

### Compte et onglet Plus

- Mot de passe oublié : passe par les pages du site.
- Liens vers Méthode, Science, FAQ, Confidentialité et le formulaire de
  retour (Tally) du site.

## Manquant sur le site

- **Accepter une invitation de groupe** : une personne invitée par email
  (statut « invité ») ne passe « actif » qu'en ouvrant le lien du groupe, le
  lien d'un événement lié, ou en répondant aux disponibilités d'un événement
  du groupe. Le tableau de bord et la page du groupe n'avaient aucun bouton pour
  accepter. C'est la cause probable du bug « membre bloqué au statut invité »
  (Groupe B) : 11 invitations en attente le 22/12/2026, toutes envoyées par
  email. L'appli a ce bouton sur la page du groupe. Fait sur le site le
  31/12/2026 : bandeau « Rejoindre le groupe » sur la page du groupe
  (`AccepterInvitationGroupe.tsx`, même route que l'appli), et étiquette
  « Invitation à accepter » sur la carte du groupe au tableau de bord.
- **Quitter ou supprimer un groupe**, et **refuser une invitation de
  groupe** : dans l'appli seulement (route `/api/groups/[id]/sortie`, prête
  pour le site). Le site masque déjà les groupes supprimés.
- **Masquer un événement** : dans l'appli seulement. Le tableau de bord du
  site affiche aussi les événements masqués.
- **Le site sur téléphone** (31/12/2026) : il n'est toujours pas adapté aux
  petits écrans, mais la barre du haut s'y réduit au logo et à « Ouvrir
  l'appli », et la page d'accueil envoie un téléphone vers `/app` (vers
  `/app/installer` sans session). Les autres pages restent accessibles.

## Sans équivalent à prévoir

- Historique des votes d'un groupe (`groups.vote_history`) : la page du site
  l'affiche, mais aucune route ne l'écrit ; il est vide pour les 18 groupes.

- Section « Brouillons » du tableau de bord : tout événement est créé en
  phase 2 (`POST /api/events`), la section reste toujours vide.
- Graphique du filtre au survol (site) : l'appli a sa propre présentation du
  filtre, adaptée au téléphone.
