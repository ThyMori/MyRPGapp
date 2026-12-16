# MyRPGapp

Table de jeu de rôle (PWA) : un canevas infini et un volet de menu à gauche. Cercle privé, données **sur l'appareil**.

Adresse : https://myrpgapp.thierry-morin.com

> Dépôt public : aucun texte de livre de règles n'est copié ici.

## Repartir de zéro (0.64.0)

Le 2026-12-16, Thierry a voulu tout enlever pour jouer une petite partie de JDR solo et ajouter les fonctions au fur et à mesure. Tout l'ancien code (dés 3D, fiches, oracles, Lonelog, cartes, globe, pions, fenêtres flottantes…) est **récupérable** : commit `57c94ec` (version 0.63.0, reste dans l'historique de `main`; le tag `avant-reset-2026-12-16` n'a pas pu être poussé depuis le conteneur : `git tag avant-reset-2026-12-16 57c94ec && git push origin avant-reset-2026-12-16` chez toi). Les données déjà écrites dans le navigateur (`localStorage` `myrpgapp.*`, IndexedDB) ne sont **pas effacées** ; la nouvelle table utilise sa propre clé `myrpgapp.table-vierge`.

## Fonctions

- **Table** : canevas infini. Souris : glisser pour déplacer, molette pour zoomer. Tactile : un doigt déplace, deux doigts pincent. Glyphe discret « Tout voir » en bas à droite de la table (toujours visible, volet fermé ou non, 0.71.0) : cadre tous les objets posés, ou revient au centre si la table est vide ; même action que le bouton du volet.
- **Volet de gauche** (façon Obsidian) : flèche ‹ pour le fermer, bouton ≡ sur la table pour le rouvrir, `Ctrl+B` pour basculer. Sur téléphone il recouvre la table (Échap ou toucher à côté le ferme) et démarre fermé.
- **Texture de la table** (0.72.0) : uni avec quadrillage (traits fins + un trait plus marqué tous les 5 carreaux, couleur au choix), bois sombre, bois clair, tapis vert, tapis bleu (feutre), parchemin, cuir, ardoise ; léger assombrissement des bords. Textures de 512 px sans couture, CC0 d'ambientCG retouchées ou fabriquées par `scripts/fabriquer-textures-table.py` (voir `public/table/LICENCE.txt`). Elles restent ancrées au canevas à tous les zooms (taille exacte, décalage ramené dans la tuile). Le volet s'adapte à sa largeur (noms longs tronqués avec « … », jamais de barre horizontale).
- **Cartes** (0.65.0) : section « Cartes » du volet. Dossiers et sous-dossiers (créer, renommer, déplacer, supprimer avec leur contenu), import d'images et de PDF (un PDF = une page à la fois, ou toutes les pages d'un coup, 40 au plus), miniatures. Toucher une carte l'ouvre en grand ; « ✎ » renomme, « ⋯ » : ouvrir, renommer, déplacer vers…, supprimer. Les nouveautés vont dans le dossier sélectionné (« Dans : … », « (racine) » pour revenir). La liste est dans `localStorage` (`myrpgapp.cartes`), les images (2048 px JPEG) dans IndexedDB `myrpgapp-table/images` ; pdf.js (Apache-2.0) n'est chargé qu'au premier PDF. Pas encore : poser une carte sur la table.
- **Carte en grand et hexagones** (0.66.0) : la carte s'affiche plein écran avec son nom modifiable en haut (✎), déplacement (glisser), zoom (molette, pincement), « Tout voir ». Panneau « Grille d'hexagones » : afficher, orientation N/S (côtés plats au nord et au sud) ou E/O (côtés plats à l'est et à l'ouest), taille (dès 0,4 % de la largeur), échelle (« 1 hexagone = … » en m, km ou miles), décalage horizontal et vertical, couleur, opacité, épaisseur. Réglage fin (0.67.0) : chaque valeur a un champ numérique, des boutons − / + (petit pas) et −− / ++ (10 pas) et un curseur ; la taille a un curseur logarithmique. « Caler à la main » : un doigt déplace la grille, deux doigts la redimensionnent (molette sur PC), la carte reste fixe, pour faire coïncider la grille avec des hexagones déjà dessinés. Les décalages bouclent (le motif se répète). Tout est enregistré par carte (`grille` dans `myrpgapp.cartes`). Le code vient de l'ancienne app (`57c94ec`, `grille.ts`), adapté. Sur téléphone, le panneau se déplie avec le bouton « Grille ».
- **Cartes posées sur la table** (0.67.0) : on glisse une carte du menu Cartes vers la table (souris ou doigt ; sur téléphone, glisser vers la droite, le volet se ferme tout seul) : elle se pose à l'endroit du lâcher, à taille raisonnable. Une carte peut être posée plusieurs fois. **Verrouillée par défaut (0.68.0)** : toucher ou glisser une carte déplace la table (même si elle remplit l'écran). Appui long (ou clic droit) = menu radial (code repris de `57c94ec`, `src/ui/menuRadial.ts`) : Modifier (poignées : un doigt déplace, deux doigts ou poignées des coins redimensionnent, ratio gardé ; on en sort en touchant ailleurs, par Échap ou « Terminer »), ✂ Rogner (cadre ajustable par les 8 poignées ; « Tout l'image » enlève le rognage), 1:1, Devant, Derrière, Retirer (la carte du menu reste). Pendant qu'on glisse une carte depuis le menu, une croix ✕ en bas de l'écran permet d'annuler (lâcher dessus ne pose rien). Le pincement de la table fonctionne selon n'importe quel axe. Suppr retire la carte en édition. La grille d'hexagones réglée pour la carte suit (même échelle, rognée comme l'image) et se met à jour quand on la règle dans la vue en grand. Supprimer une carte du menu retire ses copies de la table. Données : `objets` dans l'état de la table (`src/table/objets.ts`, pur, testé), DOM dans `src/screens/objetsTable.ts`, geste de glisser dans `src/ui/pontCartes.ts`.
- **Menu PJ et fiches de L'Anneau Unique** (0.69.0, refait en 0.70.0) : les sections du volet (Table, Cartes, PJ) sont repliées au démarrage. Section « PJ » > « L'Anneau Unique » : liste des personnages (toucher = ouvrir, ✎ renommer, ⋯ ouvrir / renommer / dupliquer / supprimer) et « + » = **fiche vierge ouverte tout de suite** (plus d'assistant : on remplit à la main). La fiche **reprend l'aspect de la page 1 de la feuille officielle** (bandeau, cadre du nom, trois colonnes Corps / Cœur / Esprit avec losanges, compétences à six losanges et case « favorite », combat, récompenses et vertus, points, endurance et espoir actuels, états, équipement de voyage, attirail de guerre, armure, casque, bouclier), **redessinée en HTML/CSS/SVG** (aucune image ni texte du livre copiés), avec des zones à remplir en écriture manuscrite (police libre Caveat, OFL) bleu stylo bille. Boutons − / + / Ajuster pour la taille (feuille de 1100 × 851 unités ; sur téléphone elle défile). SR (20 − valeur) et charge (armes, armure, casque, bouclier + fatigue ; Nains : armure ÷ 2) sont calculés mais **modifiables à la main** (la charge revient au calcul si on la vide) ; rappels « Endurance ≤ Charge » et « Espoir ≤ Ombre ». La case du portrait sert de bloc-notes. Toute écriture **réduit sa taille toute seule** pour rentrer dans sa ligne ou sa zone (minimum 11 px, 9 px dans les losanges). Entrée valide la case en cours (Ctrl+Entrée dans les zones multilignes). Une compétence favorite se marque d'une croix tracée à la main. Enregistré à chaque changement dans `myrpgapp.pj.anneau` (`localStorage`, JSON, nettoyé à la lecture). `src/pj/anneauDonnees.ts` garde les listes du livre (cultures, vocations, armes, coûts…) pour plus tard. Pas encore : jets de dés depuis la fiche, vrai portrait, PNJ, autres jeux. *L'Anneau Unique est une marque de Free League Publishing ; outil non officiel.*
- **Fiche : listes à choix et rappels de règles** (0.71.0) : Culture héroïque, Avantage culturel, Vocation, Niveau de vie, Voie de l'Ombre, Particularités et Défauts ont une saisie libre et un bouton ▾ qui ouvre la liste du livre (chaque choix avec un rappel de règle reformulé court ; Particularités et Défauts à choix multiples, Défauts selon la voie de l'Ombre). Choisir une culture propose son avantage et son niveau de vie si ces cases sont vides. Infobulle au survol du champ ; chaque compétence, attribut, SR, Endurance, Espoir, Parade, Charge, Ombre, états… a un rappel (survol sur PC, toucher sur tactile). Données dans `src/pj/anneauChoix.ts` et `anneauAides.ts` (résumés, pas de texte recopié). 0.73.0 : Garant aussi en liste ; Particularités et Défauts sur deux lignes (police réduite s'il y en a plus) ; « Connaissance des ennemis » demande la sorte d'ennemi (« Connaissance des ennemis (Orques) ») ; particularité **Arpenteur** du mode Arpenteur (Héros solitaire : Inspiré en voyage pour les jets de compétence ; résumé court, PDF non copié) ; chevron discret aligné sur la ligne ; « Niveau de vie » plus large ; « VALEUR » à droite du losange. 0.74.0 : libellés de l'en-tête et des compétences plus petits et discrets (plus de place à l'écriture) ; rappels « Endurance ≤ Charge / Espoir ≤ Ombre » en petit texte imprimé gris sous Fatigue, sans toucher la ligne ni le titre ÉTATS. 0.74.1 : infobulles et menus de choix à 16 px à l'écran, quel que soit le zoom de la feuille.
- **Volet en superposition** (0.70.0) : le volet de gauche glisse **par-dessus** la table (sur PC comme sur téléphone) sans la déplacer ni la redimensionner. Boutons compacts : importer, nouveau dossier, nouveau personnage et recentrer sont de petites icônes (info-bulle et libellé d'accessibilité). **Zoom maximal de la table : ×40** (avant ×4).
- Le choix, la vue et l'état du volet sont mémorisés.

## Organisation

- `src/table/etat.ts` : état sérialisable de la table (fond, vue, volet), nettoyé à la lecture. Pur, testé. Séparé de l'affichage pour une future synchro multi-joueurs.
- `src/table/vue.ts` : déplacement, zoom, pincement. Pur, testé.
- `src/table/cartes.ts` : dossiers et cartes (pur, testé) ; `images.ts`, `pdf.ts` : calculs purs. `src/table/grilleCarte.ts` (grille d'hexagones, pur, testé), `src/ui/visionneuseCarte.ts` (carte en grand), `src/ui/voletCartes.ts` (section du volet), `dialogue.ts` (boîtes), `imageReduite.ts`, `pdfCarte.ts`, `src/state/images.ts` (IndexedDB).
- `src/pj/` : fiches de personnages. `anneauDonnees.ts` (cultures, vocations, armes… : listes de choix), `anneauChoix.ts` (listes à choix de l’en-tête), `anneauAides.ts` (rappels de règles), `anneau.ts` (fiche, nettoyage, liste : ajouter, renommer, dupliquer, supprimer, SR, charge) : purs, testés. DOM : `src/ui/voletPj.ts` (menu), `ficheAnneau.ts` (fiche, coordonnées de la feuille), styles `src/styles/pj.css`.
- `src/screens/table.ts` : seul fichier qui touche au DOM de la table. `src/ui/volet.ts` : le volet.
- Les futurs objets de la table iront dans `#table-monde` (repère du canevas, déplacé et zoomé par la vue).

## Mise en route (développement)

```powershell
npm install        # installe les dépendances (une seule fois)
npm run dev        # serveur local, l'adresse s'affiche dans le terminal
npm test           # lance les tests
npm run build      # contrôle de types + construction dans dist/
```

## Mise en ligne (GitHub Pages, depuis 0.6.2)

1. GitHub → dépôt `ThyMori/MyRPGapp` → Settings → Pages → **Source : « GitHub Actions »** (https://github.com/ThyMori/MyRPGapp/settings/pages).
2. Le workflow `.github/workflows/pages.yml` se lance à chaque push sur `main` : vérification des versions, tests, `npm run build`, puis publication du dossier `dist`. Si une étape échoue, rien n'est publié et la version précédente reste en ligne (suivi : onglet Actions).
3. Domaine : même page Pages → « Custom domain » `myrpgapp.thierry-morin.com` (le fichier `public/CNAME` le rappelle), puis cocher **Enforce HTTPS** quand le certificat est prêt.
4. Squarespace (Domaines → thierry-morin.com → Paramètres DNS) : CNAME hôte `myrpgapp` vers `thymori.github.io`. Retirer l'ancien CNAME vers `…netlify.app` et le TXT `subdomain-owner-verification` de Netlify.
5. Retour arrière : onglet Actions → ouvrir un ancien déploiement réussi → Re-run all jobs.
6. Netlify est **en pause** : `netlify.toml` ne contient plus qu'une commande `ignore` qui annule tout build (aucun crédit consommé). Pour s'en passer complètement : supprimer le site dans Netlify.

Fixe l'adresse AVANT d'installer l'app sur des téléphones.

### Historique des essais d'hébergement

- **GitHub Pages** (jusqu'à 0.2.2) : abandonné, ses conditions excluent l'usage commercial. Pour y revenir : recréer un workflow de publication, CNAME vers `thymori.github.io`, Settings → Pages. Le fichier `public/CNAME` a été supprimé en 0.2.4.
- **Cloudflare** (essai 0.2.1) : la publication marche (`wrangler.jsonc` publie `dist`, son `name` doit rester identique au projet), mais le domaine ne peut pas y être relié sans déplacer tout `thierry-morin.com` chez Cloudflare (message « No zones match »). Non retenu : le projet Cloudflare et `wrangler.jsonc` ont été supprimés en 0.2.4.
- **Netlify** (0.2.2 à 0.6.1) : un simple CNAME chez Squarespace suffit, mais l'offre gratuite a un quota mensuel de crédits, vite consommé (chaque push = un build). Mis en pause en 0.6.2.
- **GitHub Pages** (retour en 0.6.2) : coût nul et prévisible. Ses conditions d'usage excluent l'usage commercial : sans objet pour un cercle privé, à revoir si l'app devient payante.

## Versions

Voir `CHANGELOG.md`. Numéro changé uniquement par `node scripts/bump-version.mjs`.
