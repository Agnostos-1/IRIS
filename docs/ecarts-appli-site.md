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
  modification, que pour un événement déjà créé dans ce mode.
- **Thème** : après un passage en clair, l'onglet Plus montrait encore
  « Sombre » et ne permettait plus d'y revenir. Corrigé le 22/12/2026
  (`_lib/theme.ts`, choix gardé sur le téléphone).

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

- **Mode budget global** (l'organisateur paie tout) : montant total,
  dépassement toléré, budget visible ou non des participants.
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

### Mode budget global, dans les phases

- Disponibilités : l'appli demande le budget personnel même quand
  l'organisateur paie tout ; le site le masque.
- Page de l'événement : le site affiche le budget global (s'il est visible) ;
  ses réglages permettent d'ajuster montant et dépassement toléré.
- Scénarios : avertissement « dépasse le budget » avec le coût total ;
  Filtre : nombre de scénarios exclus pour le budget.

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

- **Se déconnecter** : aucun bouton dans l'appli.
- Supprimer son compte, avec l'impact affiché (groupes et événements qui
  resteraient sans propriétaire) : `/api/profile/deletion-impact` et
  `/api/profile/delete`.
- Mot de passe oublié : passe par les pages du site.
- Liens vers Méthode, Science, FAQ, Confidentialité et le formulaire de
  retour (Tally) du site.

## Sans équivalent à prévoir

- Section « Brouillons » du tableau de bord : tout événement est créé en
  phase 2 (`POST /api/events`), la section reste toujours vide.
- Graphique du filtre au survol (site) : l'appli a sa propre présentation du
  filtre, adaptée au téléphone.
