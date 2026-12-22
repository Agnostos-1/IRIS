# Iris, la mascotte

Personnage violet à tête d'iris arc-en-ciel, nommé **Iris** (décidé le
22/12/2026). Elle accompagne le premier lancement de l'appli et pourra servir
ailleurs : retour après l'événement (étape 7 du Question Engine), écrans vides,
notifications.

## Poses disponibles

| Pose | Fichier | Usage actuel |
|---|---|---|
| `accueil` (bras ouverts) | `public/mascotte/accueil.webp` | bonjour du premier lancement, fin (« Ton profil est prêt »), carte « Ton profil reste à créer », connexion dans l'appli |
| `explique` (présente de la main) | `explique.webp` | question du prénom, présentation du jeu, email envoyé (connexion) |
| `tablette` (lit une tablette) | `tablette.webp` | adresse, transport, contraintes ; en-tête du récapitulatif du premier lancement |
| `reflexion` (main au menton) | `reflexion.webp` | budget, chargement, erreur, compte pas encore confirmé (connexion) |
| `telephone` (montre un téléphone où s'affiche IRIS) | `telephone.webp` | installation de l'appli : page `/app/installer`, page `/telecharger` du site, carte « Installe IRIS » |

Les PNG livrés (environ 1 Mo chacun) restent dans `public/mascotte/`, ignorés
par git. `node scripts/mascotte.mjs` les convertit : fond transparent découpé
autour du personnage, 720 px de haut, WebP (41 à 55 Ko). Pour une nouvelle pose,
lancer le script, puis ajouter la pose et la largeur affichée dans `IMAGES`
(`app/app/_components/Mascotte.tsx`).

## Composant

`Mascotte` (`app/app/_components/Mascotte.tsx`) : une pose et une bulle.
- Deux dispositions : grande mascotte au centre, bulle dessous (accueil,
  présentation du jeu, fin) ; petite mascotte à gauche de la bulle (questions,
  où la place va aux réponses).
- La bulle : une réaction à la réponse précédente en petit (`avant`), le titre
  de la page (`titre`, qui est le `h1`), des précisions (`apres`).
- Le texte s'écrit en une demi-seconde au plus, quelle que soit sa longueur ; un
  appui sur la bulle l'affiche d'un coup. Le reste du texte est transparent
  plutôt qu'absent, donc la bulle a sa taille finale dès le départ. Une fois
  écrit, c'est du texte simple.
- Les lecteurs d'écran reçoivent le texte entier tout de suite.
- Entrée en douceur puis léger flottement (`app/app/app-theme.css`), coupés,
  comme l'écriture, si le téléphone demande moins d'animations.

## Façon de parler

- Première personne, tutoiement, aucun emoji.
- Phrases courtes ; la bulle réagit à ce que la personne vient de répondre
  (« Bienvenue, Camille ! », « 30 € par sortie, c'est noté. »).
- Ses répliques évitent pour l'instant les accords de genre (« Bienvenue »
  plutôt que « Enchantée ») : à trancher si on veut qu'Iris soit genrée.

## Variantes qui manqueraient

- Célébration, pour « Ton profil est prêt » et la fin d'un événement.
- Tête seule, pour un avatar dans les petites cartes et les notifications.
- Au revoir, pour « Plus tard ».
