# Question Engine — illustrations

Liste des images à générer pour le jeu de cartes, avec leurs prompts. Les noms
de fichier sont ceux attendus par `lib/question-engine/banque.ts`. Décisions de
conception : `docs/question-engine.md`.

## Principe : une image par type, assemblée à l'écran

Une image unique coupée en deux pour chaque « Tu préfères ? » ne tiendrait pas :
dans les arbitrages, les deux types sont choisis à l'exécution (l'activité
préférée de la personne contre une activité moyenne). Avec 16 types, cela fait
jusqu'à 240 paires d'images, sans compter les ambiances.

L'appli assemble donc la paire elle-même, à partir d'une image par type :

- **Carte seule** (« Ça te tente ? ») : l'image occupe tout l'écran.
- **Paire** (« Tu préfères ? ») : l'écran est coupé verticalement en son centre ;
  chaque moitié montre la bande centrale de son image.
- **Choix** : on glisse vers l'option préférée ; elle s'éclaire pendant le geste,
  l'autre s'assombrit. Au lâcher, l'image choisie s'élargit jusqu'au plein écran
  et dévoile ses côtés, puis la paire suivante arrive. C'est ici que servent les
  images plus larges que la moitié d'écran : on part du sujet, on découvre la
  scène.
- **Même type des deux côtés** (AR2, AR7, AR9 et leur miroir C2, où seuls le prix,
  le trajet ou le créneau changent) : la même image, retournée horizontalement
  d'un côté ; les badges portent la différence. Si c'est trop pauvre à l'usage,
  on ajoutera une seconde scène par type.
- **Animations réduites** (réglage du téléphone) : fondu au lieu de l'élargissement.

Prix, trajet, ambiance, créneau et attente ne sont jamais dans l'image : l'appli
les affiche en badges, avec le texte de l'option, sur un dégradé sombre en bas.

## Format et cadrage

- **Format** : portrait 2:3, 1024 × 1536 px (format portrait standard des
  générateurs, ChatGPT compris). Livrables en WebP ou PNG ; je convertis et
  j'allège si besoin (cible : moins de 250 Ko par image).
- **Ce qui sera visible** (téléphone de 375 à 412 px de large, image en pleine
  hauteur) :
  - moitié d'écran : environ le **tiers central** de la largeur ;
  - plein écran : environ les **70 % centraux** ;
  - la largeur complète n'apparaît que pendant l'élargissement.
- **Zones** (gabarit : `docs/question-engine-gabarit.svg`, à superposer à
  l'image générée) :
  - sujet principal : tout entier dans le **tiers central** en largeur, dans les
    deux tiers supérieurs en hauteur ;
  - tiers gauche et droit : décor secondaire seulement, il peut être coupé ;
  - **tiers inférieur** : calme, plus sombre, sans détail important (sol, table,
    pelouse dans l'ombre) — le texte et les badges s'y posent ;
  - **bord supérieur** : calme (plafond, ciel) — la question et la progression
    s'y affichent.
- Astuce : une perspective verticale (piste, sentier, longue table, allée qui
  s'éloigne vers le centre) cadre naturellement le sujet dans le tiers central.

## Esthétique

Raccord avec l'appli : fond violet nuit (`#0B0714`, `#1A1130`), accents violet
(`#8B5CF6`) et magenta (`#E879F9`), dégradés violet vers rose. Le logo apporte le
spectre complet (rouge, orange, vert, bleu) : chaque type reçoit une **teinte
dominante** tirée de ce spectre, posée sur la base violette commune. Chaque
activité a ainsi sa couleur, et la série reste unie.

- **Style** : illustration éditoriale à aplats, grain léger, dégradés doux, liseré
  de lumière. Pas de photoréalisme : il vieillit mal, varie d'une image à l'autre
  et rend les visages étranges.
- **Personnages** : adultes stylisés ; âges, morphologies et couleurs de peau
  variés ; tenues ordinaires. Le prompt demande des traits minimaux, de dos ou
  de trois quarts, mais la série retenue (G1 à G7, 22/12/2026) a des visages
  complets, souvent de face : le rendu est réussi et homogène, on le garde
  pour toute la série. Prendre l'une de ces images comme référence de style.
- **Égalité entre cartes** : même luminosité et même saturation pour toutes les
  teintes. Une carte plus flatteuse qu'une autre fausserait les réponses. Une
  correction automatique est appliquée à la conversion (validée le
  22/12/2026) : la luminosité perçue de la bande centrale est rapprochée de
  moitié d'une valeur commune (44 sur 100). Sur les 16 types : de 28–52 à
  36–48. Les 5 variantes d'ambiance ne sont montrées qu'entre elles, dans trois
  paires fixes (AM1 à AM3) que tout le monde voit : un écart y pèserait
  toujours dans le même sens. Elles sont donc toutes ramenées à 32 (avant :
  restaurant calme 29 contre animé 51, bar calme 26) ; plus haut, les scènes
  calmes devaient être trop éclaircies.
  La correction est une exposition en lumière linéaire : les trois couleurs de
  chaque pixel sont multipliées par le même facteur, ce qui garde la teinte et
  les noirs ; un pixel qui déborde est ramené en gardant ses proportions (pas
  de bougie qui vire au blanc). La première méthode essayée, qui éclaircissait
  la luminance sans toucher à la saturation, grisait les couleurs et virait au
  lavande sur les scènes sombres.
  Pour les scènes de jour
  (visite, pique-nique, shopping), ajouter au prompt : « Lighting: evening
  golden-hour light; keep the overall brightness as low as the reference
  image, deep violet shadows, no large bright or white areas, dark calm top
  edge. »
- **Interdits** : texte, lettres, chiffres, logos, marques, étiquettes de
  bouteille, paroles à l'écran, filigrane, cadre.
- **Modes clair et sombre** : les images gardent leur propre fond sombre dans les
  deux modes ; ce sont des fenêtres sur une scène, pas des éléments d'interface.
- **Série livrée** (22/12/2026) : les 21 images, converties en WebP qualité 80
  (57 à 200 Ko, 2,5 Mo en tout). Les PNG d'origine restent dans le dossier,
  ignorés par git. Conversion : `node scripts/question-engine-illustrations.mjs`
  (tout, ou les noms donnés en argument).

## Méthode conseillée

1. Générer d'abord deux ou trois images contrastées (par exemple `restaurant`,
   `randonnee`, `soiree-festive`) et retenir le style.
2. Réutiliser l'image retenue comme référence de style pour toutes les autres
   (référence d'image, ou même conversation dans ChatGPT).
3. Générer les variantes d'ambiance à la suite, avec la même référence : seule
   l'ambiance doit changer entre `soiree-calme`, `soiree-ambiance` et
   `soiree-festive`, et entre les deux restaurants.
4. Vérifier chaque image avec le gabarit : sujet dans le tiers central, bas calme.
5. Déposer les fichiers dans `public/question-engine/`, sous les noms exacts
   ci-dessous.

## Les prompts

Chaque prompt est complet, prêt à copier. Ils sont en anglais, langue que les
générateurs suivent le plus fidèlement. Les deux derniers paragraphes de chaque
prompt (style et cadrage) sont communs à toute la série : seuls la scène et la
teinte dominante changent.

### Les 16 types

**1. `restaurant.webp`** — Restaurant (G1, et toute paire où le restaurant est tiré)

```text
Four friends sharing a meal around a small round table in a cozy restaurant, seen from slightly above and behind one of them; shared dishes and glasses in the middle of the table; a warm pendant lamp hangs right above the table, forming a vertical axis of light.

Style: flat editorial illustration with subtle grain texture and soft gradients, clean shapes, gentle rim light. Simplified stylized adult characters with minimal facial features, seen from behind or in three-quarter view, diverse ages, body types and skin tones, casual clothes. Color palette: deep violet night tones (#1A1130, #231738) for shadows and background, luminous violet (#8B5CF6) and magenta (#E879F9) accents, plus one dominant hue for this scene: warm amber candlelight. Warm, friendly, inviting mood. No text, no letters, no numbers, no logos, no brand names, no labels, no watermark, no frame.

Composition: vertical portrait 2:3. The main subject is compact and centered, entirely within the middle third of the width and the upper two-thirds of the height. The left and right thirds hold only secondary background scenery that may be cropped. The bottom third is calm, darker and uncluttered, suitable for text overlay. Keep the top edge calm.
```

**2. `escape-game.webp`** — Escape Game (G2)

```text
Three friends leaning together over an old wooden chest closed by a big padlock, one of them holding a flashlight, in a mysterious room with old maps on the walls and a locked door in the background; the chest and their heads form a tight vertical group in the center.

Style: flat editorial illustration with subtle grain texture and soft gradients, clean shapes, gentle rim light. Simplified stylized adult characters with minimal facial features, seen from behind or in three-quarter view, diverse ages, body types and skin tones, casual clothes. Color palette: deep violet night tones (#1A1130, #231738) for shadows and background, luminous violet (#8B5CF6) and magenta (#E879F9) accents, plus one dominant hue for this scene: deep teal with golden lamplight. Warm, friendly, inviting mood. No text, no letters, no numbers, no logos, no brand names, no labels, no watermark, no frame.

Composition: vertical portrait 2:3. The main subject is compact and centered, entirely within the middle third of the width and the upper two-thirds of the height. The left and right thirds hold only secondary background scenery that may be cropped. The bottom third is calm, darker and uncluttered, suitable for text overlay. Keep the top edge calm.
```

**3. `randonnee.webp`** — Randonnée (G3)

```text
Three hikers with backpacks walking away from the viewer on a forest trail that climbs straight up the middle of the image toward a distant mountain view under a twilight sky; tall trees frame the trail on both sides.

Style: flat editorial illustration with subtle grain texture and soft gradients, clean shapes, gentle rim light. Simplified stylized adult characters with minimal facial features, seen from behind or in three-quarter view, diverse ages, body types and skin tones, casual clothes. Color palette: deep violet night tones (#1A1130, #231738) for shadows and background, luminous violet (#8B5CF6) and magenta (#E879F9) accents, plus one dominant hue for this scene: fresh forest green. Warm, friendly, inviting mood. No text, no letters, no numbers, no logos, no brand names, no labels, no watermark, no frame.

Composition: vertical portrait 2:3. The main subject is compact and centered, entirely within the middle third of the width and the upper two-thirds of the height. The left and right thirds hold only secondary background scenery that may be cropped. The bottom third is calm, darker and uncluttered, suitable for text overlay. Keep the top edge calm.
```

**4. `cinema.webp`** — Cinéma (G4)

```text
Rear view of friends seated in a dark movie theater, their heads and shoulders silhouetted against a large glowing screen that shows only soft abstract light; a popcorn box between two seats; rows of seats fade into darkness on the sides.

Style: flat editorial illustration with subtle grain texture and soft gradients, clean shapes, gentle rim light. Simplified stylized adult characters with minimal facial features, seen from behind or in three-quarter view, diverse ages, body types and skin tones, casual clothes. Color palette: deep violet night tones (#1A1130, #231738) for shadows and background, luminous violet (#8B5CF6) and magenta (#E879F9) accents, plus one dominant hue for this scene: cool blue screen glow. Warm, friendly, inviting mood. No text, no letters, no numbers, no logos, no brand names, no labels, no watermark, no frame.

Composition: vertical portrait 2:3. The main subject is compact and centered, entirely within the middle third of the width and the upper two-thirds of the height. The left and right thirds hold only secondary background scenery that may be cropped. The bottom third is calm, darker and uncluttered, suitable for text overlay. Keep the top edge calm.
```

**5. `soiree.webp`** — Soirée (G5, et toute paire où le bar est tiré)

```text
A group of four friends standing around a high bar table, drinks in hand, chatting and smiling; a warmly lit bar counter with softly blurred unlabeled bottles behind them.

Style: flat editorial illustration with subtle grain texture and soft gradients, clean shapes, gentle rim light. Simplified stylized adult characters with minimal facial features, seen from behind or in three-quarter view, diverse ages, body types and skin tones, casual clothes. Color palette: deep violet night tones (#1A1130, #231738) for shadows and background, luminous violet (#8B5CF6) and magenta (#E879F9) accents, plus one dominant hue for this scene: rose pink warm neon. Warm, friendly, inviting mood. No text, no letters, no numbers, no logos, no brand names, no labels, no watermark, no frame.

Composition: vertical portrait 2:3. The main subject is compact and centered, entirely within the middle third of the width and the upper two-thirds of the height. The left and right thirds hold only secondary background scenery that may be cropped. The bottom third is calm, darker and uncluttered, suitable for text overlay. Keep the top edge calm.
```

**6. `musee.webp`** — Musée (G6)

```text
Two visitors seen from behind standing in front of a large framed abstract painting in a bright museum gallery with high ceilings; the painting is tall and centered above them; a bench and a sculpture on the sides.

Style: flat editorial illustration with subtle grain texture and soft gradients, clean shapes, gentle rim light. Simplified stylized adult characters with minimal facial features, seen from behind or in three-quarter view, diverse ages, body types and skin tones, casual clothes. Color palette: deep violet night tones (#1A1130, #231738) for shadows and background, luminous violet (#8B5CF6) and magenta (#E879F9) accents, plus one dominant hue for this scene: soft ochre gold. Warm, friendly, inviting mood. No text, no letters, no numbers, no logos, no brand names, no labels, no watermark, no frame.

Composition: vertical portrait 2:3. The main subject is compact and centered, entirely within the middle third of the width and the upper two-thirds of the height. The left and right thirds hold only secondary background scenery that may be cropped. The bottom third is calm, darker and uncluttered, suitable for text overlay. Keep the top edge calm.
```

**7. `sport.webp`** — Sport (G7)

```text
Friends playing volleyball on a park lawn at dusk, one player jumping high at the center to hit the ball, the others around in motion; the ball and the jumping player line up vertically in the middle of the image; joyful, dynamic mood.

Style: flat editorial illustration with subtle grain texture and soft gradients, clean shapes, gentle rim light. Simplified stylized adult characters with minimal facial features, seen from behind or in three-quarter view, diverse ages, body types and skin tones, casual clothes. Color palette: deep violet night tones (#1A1130, #231738) for shadows and background, luminous violet (#8B5CF6) and magenta (#E879F9) accents, plus one dominant hue for this scene: coral orange. Warm, friendly, inviting mood. No text, no letters, no numbers, no logos, no brand names, no labels, no watermark, no frame.

Composition: vertical portrait 2:3. The main subject is compact and centered, entirely within the middle third of the width and the upper two-thirds of the height. The left and right thirds hold only secondary background scenery that may be cropped. The bottom third is calm, darker and uncluttered, suitable for text overlay. Keep the top edge calm.
```

**8. `karaoke.webp`** — Karaoké (G8)

```text
A person singing enthusiastically into a microphone, standing at the center of a private karaoke room under a spotlight; friends laughing and clapping on a sofa behind; a screen showing only abstract colored shapes, no lyrics.

Style: flat editorial illustration with subtle grain texture and soft gradients, clean shapes, gentle rim light. Simplified stylized adult characters with minimal facial features, seen from behind or in three-quarter view, diverse ages, body types and skin tones, casual clothes. Color palette: deep violet night tones (#1A1130, #231738) for shadows and background, luminous violet (#8B5CF6) and magenta (#E879F9) accents, plus one dominant hue for this scene: electric violet with cyan spotlights. Warm, friendly, inviting mood. No text, no letters, no numbers, no logos, no brand names, no labels, no watermark, no frame.

Composition: vertical portrait 2:3. The main subject is compact and centered, entirely within the middle third of the width and the upper two-thirds of the height. The left and right thirds hold only secondary background scenery that may be cropped. The bottom third is calm, darker and uncluttered, suitable for text overlay. Keep the top edge calm.
```

**9. `detente.webp`** — Détente (G9)

```text
A calm spa: a still indoor pool with soft steam stretching toward the center of the image, two people in bathrobes resting on loungers at the pool's edge, candles and plants, soft light falling from above.

Style: flat editorial illustration with subtle grain texture and soft gradients, clean shapes, gentle rim light. Simplified stylized adult characters with minimal facial features, seen from behind or in three-quarter view, diverse ages, body types and skin tones, casual clothes. Color palette: deep violet night tones (#1A1130, #231738) for shadows and background, luminous violet (#8B5CF6) and magenta (#E879F9) accents, plus one dominant hue for this scene: calm turquoise blue. Warm, friendly, inviting mood. No text, no letters, no numbers, no logos, no brand names, no labels, no watermark, no frame.

Composition: vertical portrait 2:3. The main subject is compact and centered, entirely within the middle third of the width and the upper two-thirds of the height. The left and right thirds hold only secondary background scenery that may be cropped. The bottom third is calm, darker and uncluttered, suitable for text overlay. Keep the top edge calm.
```

**10. `jeux.webp`** — Jeux (G10)

```text
A bowling lane seen from behind the bowler: the ball has just been released and rolls straight up the middle of the lane toward the pins; friends cheering on both sides at the start of the lane; neon lights along the lane.

Style: flat editorial illustration with subtle grain texture and soft gradients, clean shapes, gentle rim light. Simplified stylized adult characters with minimal facial features, seen from behind or in three-quarter view, diverse ages, body types and skin tones, casual clothes. Color palette: deep violet night tones (#1A1130, #231738) for shadows and background, luminous violet (#8B5CF6) and magenta (#E879F9) accents, plus one dominant hue for this scene: neon cyan. Warm, friendly, inviting mood. No text, no letters, no numbers, no logos, no brand names, no labels, no watermark, no frame.

Composition: vertical portrait 2:3. The main subject is compact and centered, entirely within the middle third of the width and the upper two-thirds of the height. The left and right thirds hold only secondary background scenery that may be cropped. The bottom third is calm, darker and uncluttered, suitable for text overlay. Keep the top edge calm.
```

**11. `visite.webp`** — Visite (G11)

```text
A tour guide pointing up at an old stone facade with a tall arched doorway, a small group of visitors listening, on a cobbled street in golden evening light; the facade and the arch occupy the center of the image.

Style: flat editorial illustration with subtle grain texture and soft gradients, clean shapes, gentle rim light. Simplified stylized adult characters with minimal facial features, seen from behind or in three-quarter view, diverse ages, body types and skin tones, casual clothes. Color palette: deep violet night tones (#1A1130, #231738) for shadows and background, luminous violet (#8B5CF6) and magenta (#E879F9) accents, plus one dominant hue for this scene: golden-hour ochre stone. Warm, friendly, inviting mood. No text, no letters, no numbers, no logos, no brand names, no labels, no watermark, no frame.

Composition: vertical portrait 2:3. The main subject is compact and centered, entirely within the middle third of the width and the upper two-thirds of the height. The left and right thirds hold only secondary background scenery that may be cropped. The bottom third is calm, darker and uncluttered, suitable for text overlay. Keep the top edge calm.
```

**12. `spectacle.webp`** — Spectacle (G12)

```text
View from the audience toward a stage framed by red curtains; a single performer stands in a spotlight at the center of the stage; dark silhouettes of spectators' heads fill the lower part of the image.

Style: flat editorial illustration with subtle grain texture and soft gradients, clean shapes, gentle rim light. Simplified stylized adult characters with minimal facial features, seen from behind or in three-quarter view, diverse ages, body types and skin tones, casual clothes. Color palette: deep violet night tones (#1A1130, #231738) for shadows and background, luminous violet (#8B5CF6) and magenta (#E879F9) accents, plus one dominant hue for this scene: crimson red with a gold spotlight. Warm, friendly, inviting mood. No text, no letters, no numbers, no logos, no brand names, no labels, no watermark, no frame.

Composition: vertical portrait 2:3. The main subject is compact and centered, entirely within the middle third of the width and the upper two-thirds of the height. The left and right thirds hold only secondary background scenery that may be cropped. The bottom third is calm, darker and uncluttered, suitable for text overlay. Keep the top edge calm.
```

**13. `atelier.webp`** — Atelier (G13)

```text
Hands shaping clay on a potter's wheel, a bowl taking form at the center of the image; a wooden workbench with tools and finished pots around; warm workshop light.

Style: flat editorial illustration with subtle grain texture and soft gradients, clean shapes, gentle rim light. Simplified stylized adult characters with minimal facial features, seen from behind or in three-quarter view, diverse ages, body types and skin tones, casual clothes. Color palette: deep violet night tones (#1A1130, #231738) for shadows and background, luminous violet (#8B5CF6) and magenta (#E879F9) accents, plus one dominant hue for this scene: terracotta clay. Warm, friendly, inviting mood. No text, no letters, no numbers, no logos, no brand names, no labels, no watermark, no frame.

Composition: vertical portrait 2:3. The main subject is compact and centered, entirely within the middle third of the width and the upper two-thirds of the height. The left and right thirds hold only secondary background scenery that may be cropped. The bottom third is calm, darker and uncluttered, suitable for text overlay. Keep the top edge calm.
```

**14. `gastronomie.webp`** — Gastronomie (G14)

```text
A tasting counter with a wooden board of cheeses, grapes and bread and a few glasses of red wine; hands of several people reaching in; an unlabeled bottle stands upright at the center.

Style: flat editorial illustration with subtle grain texture and soft gradients, clean shapes, gentle rim light. Simplified stylized adult characters with minimal facial features, seen from behind or in three-quarter view, diverse ages, body types and skin tones, casual clothes. Color palette: deep violet night tones (#1A1130, #231738) for shadows and background, luminous violet (#8B5CF6) and magenta (#E879F9) accents, plus one dominant hue for this scene: deep burgundy wine. Warm, friendly, inviting mood. No text, no letters, no numbers, no logos, no brand names, no labels, no watermark, no frame.

Composition: vertical portrait 2:3. The main subject is compact and centered, entirely within the middle third of the width and the upper two-thirds of the height. The left and right thirds hold only secondary background scenery that may be cropped. The bottom third is calm, darker and uncluttered, suitable for text overlay. Keep the top edge calm.
```

**15. `pique-nique.webp`** — Pique-nique (G15)

```text
A picnic blanket on the grass by a lake at golden hour, baskets, fruit and drinks laid out, three friends sitting and laughing; the trunk of a large tree rises at the center behind them.

Style: flat editorial illustration with subtle grain texture and soft gradients, clean shapes, gentle rim light. Simplified stylized adult characters with minimal facial features, seen from behind or in three-quarter view, diverse ages, body types and skin tones, casual clothes. Color palette: deep violet night tones (#1A1130, #231738) for shadows and background, luminous violet (#8B5CF6) and magenta (#E879F9) accents, plus one dominant hue for this scene: sunny yellow-green. Warm, friendly, inviting mood. No text, no letters, no numbers, no logos, no brand names, no labels, no watermark, no frame.

Composition: vertical portrait 2:3. The main subject is compact and centered, entirely within the middle third of the width and the upper two-thirds of the height. The left and right thirds hold only secondary background scenery that may be cropped. The bottom third is calm, darker and uncluttered, suitable for text overlay. Keep the top edge calm.
```

**16. `shopping.webp`** — Shopping (G16)

```text
Two friends browsing a flea-market stall full of vintage objects on a lively street, one holding up an old lamp to show the other; strings of small lights above the stall.

Style: flat editorial illustration with subtle grain texture and soft gradients, clean shapes, gentle rim light. Simplified stylized adult characters with minimal facial features, seen from behind or in three-quarter view, diverse ages, body types and skin tones, casual clothes. Color palette: deep violet night tones (#1A1130, #231738) for shadows and background, luminous violet (#8B5CF6) and magenta (#E879F9) accents, plus one dominant hue for this scene: warm coral and peach. Warm, friendly, inviting mood. No text, no letters, no numbers, no logos, no brand names, no labels, no watermark, no frame.

Composition: vertical portrait 2:3. The main subject is compact and centered, entirely within the middle third of the width and the upper two-thirds of the height. The left and right thirds hold only secondary background scenery that may be cropped. The bottom third is calm, darker and uncluttered, suitable for text overlay. Keep the top edge calm.
```

### Les 5 variantes d'ambiance

Elles servent aux questions d'ambiance, où seule l'ambiance doit distinguer les
deux moitiés : même lieu, même cadrage, même style. Le calme se lit au peu de
monde et à l'espace vide ; le festif, à la foule, au mouvement et aux faisceaux
de lumière. La différence doit rester lisible sur une moitié d'écran.

**17. `restaurant-calme.webp`** — Restaurant, ambiance calme (AM1 gauche)

```text
A small quiet restaurant room with only two or three tables; two friends talking softly at a small table by a window, a single candle between them; lots of calm empty space around them; soft, muted light. Calm, intimate, quiet atmosphere.

Style: flat editorial illustration with subtle grain texture and soft gradients, clean shapes, gentle rim light. Simplified stylized adult characters with minimal facial features, seen from behind or in three-quarter view, diverse ages, body types and skin tones, casual clothes. Color palette: deep violet night tones (#1A1130, #231738) for shadows and background, luminous violet (#8B5CF6) and magenta (#E879F9) accents, plus one dominant hue for this scene: warm amber candlelight, dim. Warm, friendly, inviting mood. No text, no letters, no numbers, no logos, no brand names, no labels, no watermark, no frame.

Composition: vertical portrait 2:3. The main subject is compact and centered, entirely within the middle third of the width and the upper two-thirds of the height. The left and right thirds hold only secondary background scenery that may be cropped. The bottom third is calm, darker and uncluttered, suitable for text overlay. Keep the top edge calm.
```

**18. `restaurant-anime.webp`** — Restaurant, ambiance animée (AM1 droite)

```text
A long crowded table in a busy brasserie seen from one end, stretching away toward the center of the image; many people laughing and talking, a waiter carrying plates; warm bright lights. Lively, noisy, festive atmosphere.

Style: flat editorial illustration with subtle grain texture and soft gradients, clean shapes, gentle rim light. Simplified stylized adult characters with minimal facial features, seen from behind or in three-quarter view, diverse ages, body types and skin tones, casual clothes. Color palette: deep violet night tones (#1A1130, #231738) for shadows and background, luminous violet (#8B5CF6) and magenta (#E879F9) accents, plus one dominant hue for this scene: warm amber, bright and lively. Warm, friendly, inviting mood. No text, no letters, no numbers, no logos, no brand names, no labels, no watermark, no frame.

Composition: vertical portrait 2:3. The main subject is compact and centered, entirely within the middle third of the width and the upper two-thirds of the height. The left and right thirds hold only secondary background scenery that may be cropped. The bottom third is calm, darker and uncluttered, suitable for text overlay. Keep the top edge calm.
```

**19. `soiree-calme.webp`** — Bar, ambiance calme (AM2 droite)

```text
An almost empty lounge bar with deep armchairs; two people chatting quietly over drinks; low warm lamps; lots of calm empty space. Calm, quiet atmosphere.

Style: flat editorial illustration with subtle grain texture and soft gradients, clean shapes, gentle rim light. Simplified stylized adult characters with minimal facial features, seen from behind or in three-quarter view, diverse ages, body types and skin tones, casual clothes. Color palette: deep violet night tones (#1A1130, #231738) for shadows and background, luminous violet (#8B5CF6) and magenta (#E879F9) accents, plus one dominant hue for this scene: rose pink, dim and soft. Warm, friendly, inviting mood. No text, no letters, no numbers, no logos, no brand names, no labels, no watermark, no frame.

Composition: vertical portrait 2:3. The main subject is compact and centered, entirely within the middle third of the width and the upper two-thirds of the height. The left and right thirds hold only secondary background scenery that may be cropped. The bottom third is calm, darker and uncluttered, suitable for text overlay. Keep the top edge calm.
```

**20. `soiree-ambiance.webp`** — Bar, ambiance équilibrée (AM2 gauche, AM3 droite)

```text
A lively but not crowded bar: groups of friends around tables, relaxed conversations, a small speaker on a shelf suggesting background music; warm lights. Relaxed, social atmosphere.

Style: flat editorial illustration with subtle grain texture and soft gradients, clean shapes, gentle rim light. Simplified stylized adult characters with minimal facial features, seen from behind or in three-quarter view, diverse ages, body types and skin tones, casual clothes. Color palette: deep violet night tones (#1A1130, #231738) for shadows and background, luminous violet (#8B5CF6) and magenta (#E879F9) accents, plus one dominant hue for this scene: rose pink with violet. Warm, friendly, inviting mood. No text, no letters, no numbers, no logos, no brand names, no labels, no watermark, no frame.

Composition: vertical portrait 2:3. The main subject is compact and centered, entirely within the middle third of the width and the upper two-thirds of the height. The left and right thirds hold only secondary background scenery that may be cropped. The bottom third is calm, darker and uncluttered, suitable for text overlay. Keep the top edge calm.
```

**21. `soiree-festive.webp`** — Bar, ambiance festive (AM3 gauche)

```text
A packed dance floor in a club, a crowd dancing with raised arms, colorful light beams from above converging at the center of the image. Energetic, festive atmosphere.

Style: flat editorial illustration with subtle grain texture and soft gradients, clean shapes, gentle rim light. Simplified stylized adult characters with minimal facial features, seen from behind or in three-quarter view, diverse ages, body types and skin tones, casual clothes. Color palette: deep violet night tones (#1A1130, #231738) for shadows and background, luminous violet (#8B5CF6) and magenta (#E879F9) accents, plus one dominant hue for this scene: vivid magenta neon. Warm, friendly, inviting mood. No text, no letters, no numbers, no logos, no brand names, no labels, no watermark, no frame.

Composition: vertical portrait 2:3. The main subject is compact and centered, entirely within the middle third of the width and the upper two-thirds of the height. The left and right thirds hold only secondary background scenery that may be cropped. The bottom third is calm, darker and uncluttered, suitable for text overlay. Keep the top edge calm.
```

## Teintes dominantes (récapitulatif)

| Fichier | Teinte |
|---|---|
| restaurant, restaurant-calme, restaurant-anime | ambre (bougie) |
| escape-game | bleu-vert profond, lampe dorée |
| randonnee | vert forêt |
| cinema | bleu froid de l'écran |
| soiree, soiree-calme, soiree-ambiance | rose |
| soiree-festive | magenta néon |
| musee | ocre doré |
| sport | orange corail |
| karaoke | violet électrique, projecteurs cyan |
| detente | turquoise |
| jeux | cyan néon |
| visite | ocre de pierre, lumière dorée |
| spectacle | rouge cramoisi, projecteur doré |
| atelier | terre cuite |
| gastronomie | bordeaux |
| pique-nique | jaune-vert ensoleillé |
| shopping | corail et pêche |
