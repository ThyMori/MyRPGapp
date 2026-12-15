# MyRPGapp

Application de jeu de rôle (PWA) : dés en 3D, fiches de personnages, oracles.
Cercle privé, données **sur l'appareil** uniquement pour l'instant. Premier jeu : **L'Anneau Unique** (The One Ring 2e).

Adresse prévue : https://myrpgapp.thierry-morin.com

> Dépôt public : aucun texte de livre de règles n'est copié ici. Les symboles (œil, rune) sont dessinés par l'app.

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

## Fonctions livrées

| Version | Fonction |
|---|---|
| 0.17.0 | GodHorizon : carte hexagonale (cases de 250 m de rayon sur un vrai lieu, départ Canéjan, changeable), zoom et déplacement au doigt, brouillard de guerre (cases jamais vues noires, cases vues qui s'assombrissent avec le temps de jeu), déplacement case par case (20 min de jeu), +6 h / +1 jour, couleur d'après le relief réel (tuiles Terrarium) ; code dans `src/carte/` (logique pure, 15 tests) et `src/screens/carte.ts`. Pas encore : bâtiments et sols OSM |
| 0.18.0 | GodHorizon : le déplacement n'est plus gratuit. On trace un trajet case par case sur la carte, il est découpé en étapes de même difficulté (d'après le dénivelé réel) et chaque étape demande un d100 en 3D (meilleure de CON×5 et Orientation, moins malus de terrain et de lumière) ; le temps passe selon le terrain et le résultat, une maladresse égare. Règle écrite dans `archive/regles/deplacement.md`, logique pure dans `src/carte/voyage.ts` (5 tests). Sols OSM pas encore lus |
| 0.19.0 | GodHorizon : cartes manuscrites, des objets (achetés ou trouvés) qui dessinent en parchemin approximatif une zone jamais visitée ; on peut y tracer un trajet (0.18.1 : sans carte, pas de trajet au-delà d'une case inconnue). Règle `archive/objets/carte-manuscrite.md`, logique dans `src/carte/etat.ts`. Provisoire : on les obtient via Lieu, pas encore depuis un inventaire |
| 0.20.0 | GodHorizon : sols lus dans OpenStreetMap par Overpass (eau, marais, forêt, champs, prairie, bâti, friche, plus chemins et cours d'eau), par morceaux de 5×5 cases, gardés sur l'appareil ; ils colorent la carte et ajoutent de la difficulté au voyage (chemin = −1). Logique pure testée dans `src/carte/sol.ts` et `osmLecture.ts` (6 tests), réseau dans `osm.ts`. Le réseau n'a pas pu être essayé en vrai (seulement avec une réponse simulée) |
| 0.21.0 | GodHorizon : cases dessinées façon jeu de stratégie, tout au canevas sans image : pins, sillons de champs, vagues, roseaux et flaques, maisons, buissons, bosses de collines d'après le relief, chemin sinueux, lumière douce sur chaque case ; le dessin d'une case ne change jamais (graine = coordonnées). Code `src/carte/texture.ts` et `semis.ts` (2 tests) |
| 0.22.0 | GodHorizon : le terrain n'est plus une mosaïque d'hexagones plats mais une image continue calculée au pixel : couleurs qui se fondent d'un sol à l'autre avec des frontières irrégulières, textures (sous-bois, sillons, reflets d'eau, marais, friche), relief ombré d'après l'altitude réelle, forêts de petits arbres ronds, brouillard qui mord sur les bords. Quadrillage discret par-dessus. Code `src/carte/terrain.ts` (3 tests) |
| 0.23.0 | GodHorizon : rivières et ruisseaux d'OpenStreetMap tracés en courbes lissées qui traversent les cases (voilés par le brouillard), bâtiments dessinés un à un en pseudo-3D (mur, toit, ombre, orientation réelle), montagnes à deux faces avec neige au-dessus de 1700 m et collines d'après le relief, roche en haute altitude. Rivières et bâtiments gardés sur l'appareil (`carte.details`). Code `src/carte/decor3d.ts`, `osmLecture.ts` (4 tests). Vérifié à l'écran avec des données simulées, pas encore avec le vrai OpenStreetMap |
| 0.23.1 | Documentation seulement : proposition de carte du monde en hexagones H3 (cases de voyage d'environ 0,9 km), fiches de cases calculées à la demande, brouillard à trois états, paquets de région hors ligne. Voir `docs/carte-du-monde.md`. Aucun changement de comportement |
| 0.24.0 | GodHorizon : la carte passe sur la grille mondiale H3 (bibliothèque h3-js), cases de voyage de résolution 8 (environ 0,9 km de centre à centre) : on peut jouer n'importe où sur Terre, les cases ont un identifiant stable, les sols lus sont gardés par case. Position, brouillard, trajet, cartes manuscrites convertis ; anciennes sauvegardes (cases de 250 m) converties au premier lancement. Dessin : maillage des centres de cases (plus proche voisin), terrain continu inchangé. Temps de base 20 min par case, seuils de pente doublés. Code `src/monde/grille.ts` et `ancien.ts`, 216 tests |
| 0.24.1 | Carte : zoom, dézoom et déplacement fluides. Pendant le geste, une seule image légère par rafraîchissement d'écran (échantillons de 8 px, deux déformations au lieu de quatre, ni textures fines ni décors), puis l'image nette 0,18 s après la pause ; plusieurs réponses d'altitude ou de sols ne redessinent qu'une fois. Mesuré en navigateur sans écran : 20 crans de molette passent de 1 700 ms à moins de 25 ms |
| 0.24.2 | Carte : les routes sont les vraies routes d'OpenStreetMap (autoroutes, nationales, départementales, petites routes en trait plein ; pistes en pointillés ; ni rues ni sentiers), tracées en courbes continues et voilées par le brouillard, à la place des arcs au hasard par case. Les bâtiments ne sont plus dessinés un à un : chaque case garde seulement leur nombre et leur centre, et montre un hameau (4 bâtiments et plus), un village ou une ville avec de 2 à 11 maisons groupées. Stockage `carte.details2` bien plus léger |
| 0.27.2 | Globe : pendant le geste, une vraie sphère 3D texturée tourne sur la carte graphique (fluide) ; le dessin net des frontières revient au repos. |
| 0.27.3 | Le glissement vers la droite qui ouvre le menu latéral ne marche plus que depuis le bord gauche de l'écran (plus d'ouverture involontaire en naviguant sur la carte). |
| 0.27.4 | Plus de zoom de la page (pincement, double-toucher) ni de rechargement en tirant vers le bas ; bouton ⇄ en haut du menu latéral pour forcer un rechargement. |
| 0.45.0 | **Oracles** (Lonelog → Oracles, bouton Oracles de l'éditeur) : catalogue classé par thème avec recherche ; de départ Oui/Non (d100 contre une probabilité, « et… » / « mais… »), Action (100 verbes), Thème (100 noms), Définition (100 adjectifs) ; oracles personnels (table de 2 à 100 entrées) ; chaque tirage propose « Ajouter au carnet ». **Mode des dés** dans le menu ⚙ : lancés par l'application (3D) ou par moi (dés réels : l'app demande le résultat) ; appliqué aux oracles et aux jets d100 des fiches BRP. L'écran « Oracles » quitte L'Anneau Unique pour Lonelog. Code : `src/oracles/` (pur, 12 tests), `src/screens/oracles.ts`, `src/ui/d100.ts`, `src/ui/askRoll.ts`. |
| 0.50.2 | Table de jeu : déplacement tactile des notes non coupé, menu radial qui reste ouvert au lever du doigt |
| 0.49.1 | Table de jeu : le menu radial répond sur toute la note, la barre du haut ne l'ouvre plus en cours de glissement |
| 0.49.0 | **Table de jeu : menu radial, échelle et hexagones, pin à glisser, fonds** (voir « Table de jeu » plus bas) |
| 0.51.0 | **Table de jeu : fiches de personnage à glisser sur la table** (panneau de gauche ; voir « Table de jeu » plus bas) |
| 0.50.0 | **Table de jeu : un PDF devient une carte** (choix de la page ; voir « Table de jeu » plus bas) |
| 0.48.0 | **Menu nettoyé** : GodHorizon et Lonelog ne font plus qu'un seul jeu, **Générique** (même thème gris neutre). Carnets (Lonelog), Oracles, Fiche personnage, Table de jeu, Personnages BRP (ex-« Personnages » de GodHorizon), Carte et Archive y sont rangés ; rien n'est perdu (mêmes écrans, mêmes données). Les liens `?ecran=…` marchent comme avant. |
| 0.47.0 | **Table de jeu, phase 2 : cartes et pins** (voir « Table de jeu » plus bas) |
| 0.46.0 | **Table de jeu** (Lonelog → Table de jeu, phase 1) : canevas infini (déplacement, zoom molette / pincement), notes collantes colorées (écrire, déplacer, redimensionner, dupliquer, supprimer), plusieurs tables enregistrées sur l'appareil, export / import en fichier JSON ; structure d'objets prévue pour les cartes, dés, fiches et liens vers les carnets (`src/table/`, 28 tests). Essayé dans un navigateur de bureau (souris, molette, import / export) ; pas encore avec un vrai écran tactile |
| 0.44.0 | **Lonelog** : « Fiche du carnet » et « Exporter » passent dans le menu ⋮ ; nouvel écran **Fiche personnage** (Lonelog → Fiche personnage, bouton Personnage de l'éditeur) : choix du personnage BRP, points de vie et de pouvoir, compétences à lancer d'un toucher, retour au carnet ; chaque jet fait depuis une fiche (BRP ou L'Anneau Unique) propose « Ajouter au carnet » (ligne `d:` ajoutée au carnet ouvert, sinon au dernier utilisé, sinon un neuf). Code : `src/screens/perso.ts`, `src/lonelog/capture.ts`. |
| 0.43.0 | **Lonelog** (troisième jeu du menu) : carnets d'histoires écrits ligne par ligne avec la notation Lonelog. Une liste déroulante dans la marge choisit le type de chaque ligne ; Entrée crée la ligne suivante au type logique ; numérotation automatique des scènes. Export en Markdown ou en carnet papier, import d'un journal existant. Voir la section « Carnets Lonelog » ci-dessous. |
| 0.42.0 | Globe : on sent le biome, la saison et l'heure : palette et arbres selon le climat (taïga, tempéré, méditerranéen, tropical…), feuillus nus ou roux, neige selon l'altitude et la saison, lumière du jour et de la nuit, texte « tempéré · été · matin ». |
| 0.41.0 | Globe : hexagones enfin jointes (grille découpée en fuseaux de 2°), shader d'eau animé, et sol adapté à la date (bâti, cultures, routes, soleil, saison). |
| 0.40.1 | Globe : double flèche circulaire clignotante sur les cases non chargées ; chargement corrigé (tuiles d'objets oubliées, essais répétés, fenêtre de sol 7 × 7, centre d'abord, tuiles redessinées gardées). |
| 0.40.0 | Globe : textures de sol riches par type (canopée, herbe, parcelles de champs avec sillons, rangs de vigne, eau, toits, sable, roche), relief à l'échelle réelle. |
| 0.39.0 | Globe : de près, vue inclinée en perspective (42°) avec relief réel (tuiles d'altitude Terrarium, accentué 2,5 fois), sol redessiné adouci, objets 3D et contours des cases posés sur le relief, brume au loin. |
| 0.38.0 | Globe : sol redessiné d'après OpenStreetMap (routes et cours d'eau à leur vraie place) et objets 3D fabriqués en code (arbres, maisons, vigne, rochers, meules) à la place des pictogrammes. |
| 0.37.2 | Globe : correction, le plafond interne de zoom (2 000×) bloquait à environ 7 km ; il est relevé pour que 3 cases tiennent bien dans la largeur de l'écran. |
| 0.37.1 | Globe : zoom maximum porté à 3 km de large (3 cases sur la largeur de l'écran). |
| 0.37.0 | Globe : chaque hexagone résume en pictogrammes (moyenne des couleurs de la tuile OpenStreetMap lue, jamais affichée) ; le fond de rues de 0.36.0 est retiré, le satellite reste. |
| 0.36.0 | Globe : zoom maximum = 7 km de large (7 cases). Au-delà du niveau 12 du satellite, la carte de rues OpenStreetMap (tuiles `tile.openstreetmap.org`, © contributeurs d'OpenStreetMap, ODbL) prend le relais ; repli sur le satellite si elle est injoignable. |
| 0.35.0 | Globe : outil de mesure. Bouton Mesure : on touche la carte pour poser des points, la distance de chaque segment et le total s'affichent (grand cercle, `src/globe/mesure.ts`) ; Effacer, Fin mesure. |
| 0.34.2 | Globe : la grille d'hexagones apparaît dès 25 km de large (au lieu de 50). |
| 0.34.1 | Globe : correction d'échelle, les centres d'hexagones voisins sont à 1 km (rayon de case 577 m). |
| 0.34.0 | Globe : zooms supplémentaires jusqu'à 8 km de large avec une grille d'hexagones dont les centres voisins sont à 1 km (rayon 577 m, pointe en haut, `src/globe/hexa.ts`) visible dès 25 km de large ; contours seulement pour l'instant. |
| 0.33.3 | Globe : le dernier niveau de zoom dépend de l'écran : sa largeur représente 50 km (`zoomMaxPour` dans `src/globe/vue.ts`). |
| 0.33.2 | Globe : zoom maximum porté à 240× (environ 45 km de large), juste avant la future carte hexagonale. |
| 0.33.1 | Globe : au dernier niveau, tous les points de localités sont dessinés (même sans nom), noms placés sur 8 côtés, seuil abaissé à 2 000 habitants de 40× à 80×. |
| 0.33.0 | Globe : bien plus de villes au dernier niveau (135 233 localités de 1 000 habitants et plus, GeoNames), chargées par carrés de 5° selon la vue. |
| 0.32.0 | Globe : dernier niveau de zoom (160×, environ 70 km de large) avec toutes les petites localités, et échelle en km en bas à gauche. |
| 0.31.0 | Globe : les grandes villes et capitales s'affichent dès le zoom pays, de plus en plus nombreuses en zoomant (noms français, sans chevauchement). |
| 0.30.7 | Globe : nouveau dessin 3D robuste (grille déjà projetée en pixels par la même projection que le dessin 2D, `src/globe/maillage.ts`) au lieu d'une sphère géante au zoom max, qui ne s'affichait pas sur certaines cartes graphiques (Intel Iris Xe) ; repli sur le dessin 2D si la 3D reste vide. |
| 0.30.6 | Globe : la position et le niveau de zoom sont gardés sur l'appareil et retrouvés au lancement (le globe ne se recentre plus tout seul sur toi si une vue était gardée). |
| 0.30.5 | Globe : contrôle du rendu 3D (lecture du pixel du centre, repli sur la photo simple si vide) et ligne de diagnostic en bas de la carte (rendu, tuiles, carte graphique). |
| 0.30.4 | Globe : shader plus tolérant (lectures sans condition, noms sûrs) et repli automatique sur la photo seule si la carte graphique refuse le shader (la ligne d'information donne la raison). |
| 0.30.3 | Globe : tuiles Sentinel-2 d'EOX (bien plus fines, jusqu'au niveau 12) avec repli sur la NASA ; la ligne d'information dit quelle image est utilisée ou si elles sont indisponibles. |
| 0.30.2 | Globe : les tuiles satellite ne disparaissent plus quand la fenêtre ou le niveau de détail change (l'ancienne mosaïque reste affichée sous la nouvelle jusqu'à son arrivée) ; la fenêtre ne se recentre que si on s'approche de son bord. |
| 0.30.1 | Globe : texture affinée de près avec des tuiles satellite NASA (Blue Marble, jusqu'à ~500 m par pixel) pour la zone visée. |
| 0.30.0 | Globe : zoom plus poussé (jusqu'à 40×) ; de très près, frontières et nom des régions du seul pays au centre (départements en France, États, provinces…). |
| 0.29.1 | Date du monde : vrai calendrier (grille du mois, flèches, année et heure), bouton Maintenant sur le calendrier. |
| 0.29.0 | Globe : date du monde choisissable (menu ⚙ ou bouton Date, passé lointain ou futur), frontières et noms de pays selon la date, bouton Maintenant. |
| 0.28.0 | Globe : photo de la Terre en basse définition (NASA Blue Marble) sur la sphère ; les frontières nettes et le nom du pays se dessinent par-dessus au repos. |
| 0.27.0 | GodHorizon : la carte repart d'un globe terrestre tournable (point bleu de ta position réelle, zoom maximal = un pays avec son nom et sa frontière). |
| 0.27.1 | Globe : dessin allégé pendant le geste (fond simplifié, sans quadrillage), détail complet au repos ; environ huit fois plus rapide en mesure. |
| 0.26.0 | GodHorizon : l'ancienne carte est retirée (gardée sur la branche `archive-carte-0.25.0`) ; l'écran Carte est vide en attendant sa reconception ; h3-js retiré. |
| 0.25.0 | GodHorizon : les cartes manuscrites s'affichent comme de vraies cartes de roman, dessinées à l'encre sur parchemin vieilli : cadre double, titre en rouge dans un cartouche (nom de la ville ou de la région, saisi dans Lieu), collines et pics hachurés, petits arbres, roseaux, côtes ombrées, rivières, routes en pointillés, maisons des lieux habités, rose des vents, mention « dessinée de mémoire, approximative ». Les sols et altitudes de la zone sont lus même sans y être allé. Bouton « Cartes manuscrites » sur l'écran Carte, Retour géré. Code `src/carte/parchemin.ts` |
| 0.16.0 | GodHorizon : le d100 se lance avec deux dés 3D (deux d10 : dizaines « 00 à 90 » et unités), mêmes rebonds, son et effacement que les autres dés ; le résultat s'affiche à l'arrivée des dés (`src/dice3d/percentile.ts`, `trapezoFaces` dans `faces.ts`) |
| 0.15.0 | GodHorizon : fiche de personnage BRP (7 caractéristiques, PV, PP, bonus aux dégâts, 33 compétences en %, compétences perso), jet d100 en touchant une compétence (réussite coche la case), veillée de progression ; code dans `src/brp/` (logique pure, 12 tests), `src/screens/brp.ts`. Bases et seuils écrits de mémoire : À VÉRIFIER avec le livre |
| 0.14.0 | Deux jeux séparés dans le tiroir : L'Anneau Unique (lanceur, personnages, oracles) et GodHorizon (archive), chacun avec son thème ; GodHorizon en gris neutre, polices sans empattement (`:root[data-game='godhorizon']` dans `tokens.css`, `src/games.ts` : écrans et accueil de chaque jeu) |
| 0.13.0 | Archive : écran de lecture des fichiers du dossier `archive/` (règles BRP additionnelles, oracles, objets, aventures de GodHorizon), par familles, avec recherche ; Retour ramène à la liste |
| 0.10.1 | Fiches : « Autre (saisie libre)… » dans chaque menu (valeurs hors livre) ; Retour depuis le lanceur ouvert par une compétence ramène à la fiche, au même endroit |
| 0.12.0 | Fiches : seuil de réussite 18 ou 20, section « Départ » en menus (jeu d'attributs, favorites, armes), calculs automatiques contournables, verrou avec valeurs de jeu surlignées |
| 0.11.0 | Fiches : bouton « i » (détail court + page du livre) à côté de chaque champ à menu et des listes de Vertus / Récompenses ; défauts des voies de l’Ombre corrigés (4 par voie, table du livre) |
| 0.10.0 | Fiches : menus déroulants alimentés par le livre (culture, avantage culturel, vocation, niveau de vie, garant, 3 particularités, voie de l'Ombre, 2 défauts, ajout de récompenses et de vertus) ; la culture remplit avantage et niveau de vie, la vocation remplit voie de l'Ombre et particularité |
| 0.9.2 | Fiches : tout ce qui est rempli en écriture manuscrite (Caveat), cases cochées d'une croix au crayon, états lisibles sur le papier |
| 0.9.1 | Fiches de personnages : look de la fiche papier (parchemin crème, encre rouge, cadres, cercles et cases rouges, titres Almendra SC, texte Gentium Plus, deux polices libres OFL hébergées dans l'app) |
| 0.9.0 | **Fiches de personnages** (appareil seulement) : liste, création, duplication, suppression avec confirmation, éditeur à sections repliables, enregistrement automatique, lien avec le lanceur (toucher une compétence) |
| 0.8.1 | Annonce « RÉUSSITE » (or) / « ÉCHEC » (rouge) sobre et silencieuse, en police lisible, dès que les dés sont immobiles ; retrait du style arcade et des voix de 0.7.0 / 0.8.0 ; réglage dans le menu ⚙ |
| 0.6.2 | Retour sur GitHub Pages (workflow `pages.yml` + `public/CNAME`), Netlify mis en pause (`netlify.toml` annule les builds) ; aucun changement dans l'app |
| 0.6.0 | Dés annulés par l'état Épuisé : ils se flétrissent (ternis, recroquevillés, lueur rouge à chaque battement) avec un battement de cœur qui faiblit |
| 0.5.0 | Fête des runes de réussite (τ) sur un jet réussi : 1 rune = sympa (1,8 s), 2 = grandiose (2,8 s), 3 ou plus = épique (3,8 s), en 3D avec son ; jouée après un éventuel présage ; repli en dessins plats |
| 0.4.0 | Présages en rendu 3D (shaders WebGL) : Œil de feu avec flammes, braises, battements, tremblement au cor ; bâton de Gandalf avec cristal rayonnant, onde de lumière, poussière d'étoiles ; réglage « Effets des présages » (élevés / réduits / simples), baisse automatique si l'appareil rame |
| 0.3.0 | Présages : scène plein écran animée avec son quand l'Œil de Sauron (feu, battements, cor dissonant) ou la Rune de Gandalf (bâton en lumière bleue, carillon féérique) sort sur le dé du Destin gardé ; Œil et rune redessinés avec plus de détails ; plus de trait sous le 6 du d6 |
| 0.2.7 | Chiffres et symboles gravés (creusés) dans les dés (relief calculé par `src/dice3d/engrave.ts`) ; symbole de réussite en tau grec (τ), petit, avec le 6 au milieu de la face |
| 0.2.6 | Dés blancs couleur crème ; angles et arêtes des dés arrondis, faces toujours plates (`src/dice3d/rounded.ts`) |
| 0.2.5 | Mise à jour fiable lors d'un changement d'hébergeur ou d'une panne : si le serveur répond 404 ou une erreur 5xx, l'app s'affiche depuis le cache (comme hors ligne) ; une erreur n'est jamais gardée en cache ; 9 tests du service worker |
| 0.2.4 | Nettoyage après l'essai : suppression de `wrangler.jsonc` et de `public/CNAME` ; aucun changement dans l'app |
| 0.2.3 | Netlify devient l'hébergement officiel ; tests et contrôle de version avant chaque publication ; arrêt de la publication GitHub Pages ; aucun changement dans l'app |
| 0.2.2 | Essai de publication sur Netlify (ajout de `netlify.toml`) ; aucun changement dans l'app |
| 0.2.1 | Réparation de la publication Cloudflare (ajout de `wrangler.jsonc`) ; aucun changement dans l'app |
| 0.2.0 | Dés plein écran (arrivée par le bas, rebonds sur les bords, effacement en fondu après 3 s) ; dés noirs ou blancs aux chiffres rouges, plus gros ; bruit des dés (roulement et chocs), les deux réglages dans le menu ⚙ |
| 0.1.0 | Squelette PWA (tiroir, bouton Retour, dernier écran, aide « i », installation, hors ligne) ; lanceur de dés 3D de L'Anneau Unique (dé du Destin d12 + dés de Maîtrise d6), historique des jets |

## Droits par rôle

Sans objet : pas de comptes, tout reste sur l'appareil.

## Migrations Supabase

Aucune : pas de base de données.

## Règles à vérifier avec le livre

Centralisées dans `src/rules/tor.ts` (objet `REGLES`). Codées de mémoire, **à confirmer** :

| Règle | Valeur codée |
|---|---|
| Dé du Destin | d12 : faces 1 à 10, Œil (valeur 0), Rune de Gandalf (valeur 12, réussite automatique) |
| Dés de Maîtrise | d6, la face 6 = rune de réussite |
| Épuisé | les dés de Maîtrise 1 à 3 comptent 0 |
| Mélancolique + Œil | échec automatique |
| Favorisé / Défavorisé | 2 dés du Destin, on garde le meilleur / le pire |
| Réussite | total ≥ SR (défaut 14, plage 2–24), 0 à 8 dés de Maîtrise |
| Niveaux | 1 rune = Grande réussite ; 2 runes ou plus = Réussite extraordinaire |

Le vocabulaire français (Dé du Destin, Dés de Maîtrise, Épuisé, Mélancolique, SR…) est à confirmer.

## Principe des dés 3D

Le résultat est **tiré** par `crypto.getRandomValues`. La 3D ne fait qu'**animer** (~1,1 s) un lancer qui se termine exactement sur les faces tirées.

- **Plein écran** : un calque `<canvas id="dice-canvas">` couvre tout l'écran, transparent. Il capte les appuis seulement pendant le lancer (un appui arrête les dés) ; ensuite les appuis passent à travers. Les dés restent 3 s puis s'effacent en fondu.
- **Trajectoire** (`src/dice3d/trajectory.ts`) : chaque dé arrive du bas, file vers une cible parfois « repliée » derrière un mur, rebondit, puis se pose à sa place (`layout.ts`, répartition sans chevauchement).
- **Couleurs** : `--die-body`, `--die-ink`, `--die-edge` dans `tokens.css` ; l'attribut `data-dice` (`black` / `white`) sur `<html>` choisit le jeu de couleurs.
- **Son** (`src/audio/diceSound.ts`) : fabriqué par l'appareil (Web Audio), aucun fichier. Un « toc » par rebond et par choc, programmé d'après la trajectoire.
- Animation coupée si l'appareil réduit les animations (les dés apparaissent posés, un seul « toc »).

### Présages (0.3.0)

- `src/ui/omens.ts` : construit la scène (dessins SVG) et la ferme au toucher, au bouton Retour (`close-omen`) ou au lancer suivant ; `src/styles/omens.css` : mouvements (≈ 2,8 s) ; `src/audio/omenSound.ts` : sons synthétisés.
- Seulement pour le dé du Destin **gardé** (Favorisé / Défavorisé : l'autre dé ne déclenche rien). Le réglage « Son des dés » coupe aussi le son des présages.
- Animations réduites : image fixe pendant 1,8 s, sans mouvement.

### Rendu 3D des présages (0.4.0)

- `src/omen3d/shaders.ts` : programmes graphiques (GLSL), un rectangle plein écran dont chaque pixel est calculé par la carte graphique (aucune image, aucune bibliothèque) ; `OmenGL.ts` : moteur WebGL ; `timeline.ts` : chronologie pure (testée) synchronisée avec les sons ; `quality.ts` : niveaux d'effets (pur, testé).
- Menu ⚙ « Effets des présages » : **élevés** (résolution jusqu'à 1,5×), **réduits** (0,6×, moins de couches de bruit), **simples** (dessins plats SVG de 0.3.0). Si les 12 premières images sont lentes (> 30 ms), la qualité baisse toute seule.
- **Fête des tau (0.5.0)** : `tauTier` (`src/omen3d/tier.ts`) donne le niveau d'après le nombre de runes des dés de Maîtrise, seulement si le jet est réussi (pas sur un échec, pas pour la rune de Gandalf). Jusqu'à 5 tau sont dessinés. Les scènes s'enchaînent (`playOmens`) : présage puis fête. Chronologie : `tauState` dans `timeline.ts`.
- **Dés flétris (0.6.0)** : `src/dice3d/wither.ts` (chronologie pure testée : flétrissement et battements) partagée par l'animation (`DiceStage.ts`) et le son (`src/audio/heartSound.ts`). Concerne les dés de Maîtrise « ignorés » par Épuisé ; commence 0,25 s après l'arrivée et dure 1,9 s (dés ramenés à ~60 % de leur taille) ; les dés restent 1,2 s de plus à l'écran. Le battement mêle un fondamental (~100-120 Hz) et son octave, plus un claquement : les graves purs sont inaudibles sur un haut-parleur de téléphone. Animations réduites : état flétri montré directement, sans battements.
- **Annonce Réussite / Échec (0.8.1)** : `src/ui/verdict.ts` (une bande au centre de l'écran), `omens.css` (style, police Cormorant Garamond déjà dans l'app), `src/ui/verdictPlan.ts` (`planHold`, pur et testé). Elle apparaît dès que les dés sont immobiles (2,4 s), **sans son**, **en même temps** que le présage (Œil / rune) et la fête des tau, qui s'animent **par-dessus** elle : calque `#verdict` (z-index 52, sous les présages à 55), indépendant de la file des présages. Elle reste 1,2 s de plus que la dernière animation (`dureeTotaleMs`), et les dés restent visibles jusqu'à sa fin. Un toucher ou Retour ferme tout. Réglage dans le menu ⚙. Les essais précédents (arcade pixel en 0.7.0, arcade fantasy avec voix synthétisée en 0.8.0) ont été jugés illisibles et envahissants : ils sont dans l'historique git si besoin.
- Repli automatique sur les dessins plats si WebGL manque ou si le contexte est perdu.

| Seuil de réussite d'un attribut (fiche) | 20 − valeur de l'attribut (valeur de 2 à 8) ; compétences de combat : Corps |
| Compétence favorisée (fiche) | dé du Destin Favorisé dans le lanceur |

## Fiches de personnages (0.9.0)

- Code : `src/characters/` (`model.ts` types et listes, `sanitize.ts` remise en ordre, `derive.ts` calculs et préparation d'un jet, tests dans `characters.test.ts`), `src/state/characters.ts` (stockage), `src/screens/characters.ts` (écran), `src/ui/sheetFields.ts` (champs), `src/styles/characters.css`.
- Look (0.9.1) : papier `--paper`, encre `--ink-red`, texte `--ink-text` (tokens.css) ; titres en Almendra SC et texte en Gentium Plus, alternatives libres aux polices de la fiche. Les couleurs ont été relevées sur la fiche. L'en-tête et le tiroir de l'app gardent le thème sombre.
- Mise en page inspirée de la fiche papier alternative d'Anneau Unique (mêmes rubriques), **sans reprendre ses illustrations ni ses textes** : dépôt public, la fiche d'origine est « pour usage personnel ».
- Rubriques : Personnage (+ Histoire), Vaillance / Sagesse / Points, Attributs (valeur 2 à 8, seuil calculé), 18 compétences (rang 0 à 6, case favorisée), Endurance, Espoir, États (Épuisé, Mélancolique, Blessé + blessure), Récompenses et Vertus, Combat (4 compétences de combat, attirail de guerre, armures, parade et protection avec totaux), Équipement de voyage et Trésor.
- Données : clé `myrpgapp.characters` (liste de fiches), `myrpgapp.character-open` (dernière fiche ouverte, rouverte au démarrage). Une fiche abîmée ou ancienne est complétée par des valeurs sûres (`sanitizeCharacter`), jamais perdue en bloc.
- Lien avec le lanceur : toucher le nom d'une compétence règle le lanceur (dés de Maîtrise = rang, SR = 20 − attribut, Favorisé si cochée, Épuisé / Mélancolique repris des états) et l'ouvre.
- Bouton Retour : ferme une fenêtre, puis la fiche (retour à la liste), puis revient au lanceur. Depuis le lanceur ouvert par une compétence, Retour ramène à la fiche (`showScreen(id, retour)` dans nav.ts, décision `return-to-origin` dans backPolicy.ts).
- Automatisation, verrou et SR 18/20 (0.12.0) : `src/characters/depart.ts` (tableaux de culture du livre : 6 jeux d'attributs, rangs de départ, bases Endurance / Espoir / Parade ; fonctions pures testées dans `depart.test.ts`). Section « Départ (création) » : menus qui remplissent attributs, favorites (culture : une des deux ; vocation : deux des trois), armes (rang 2 et rang 1) et un bouton pour remettre les compétences et le trésor au départ. « Calculs automatiques » (actif sur une nouvelle fiche, **coupé sur les anciennes**) : Endurance max = Corps + base, Espoir max = Cœur + base, Parade = Esprit + base, Épuisé si Endurance actuelle ≤ Charge + Fatigue, Mélancolique si Ombre ≥ Espoir actuel ; la valeur actuelle suit le maximum si elle était pleine. Champs calculés grisés « (auto) » ; les décocher libère tout. Menu « Seuil de réussite » (`srBase` 20 ou 18, repris par le lanceur). Bouton « Verrouillée / Modifiable » : `inert` sur tout sauf les valeurs de jeu (`vivant()` dans `sheetFields.ts`, surlignées avec `--live-bg`). **Non automatisé** : Charge (armes et armures), effets des vertus sur les maximums (Résistance, etc.), Infatigable. **À vérifier avec le livre** : la règle Épuisé (comparaison Endurance actuelle / Charge + Fatigue) et le trésor de départ du niveau « Modeste ».
- Boutons « i » (0.11.0) : `src/characters/details.ts` (résumés courts de ma main, page du livre, jamais de phrase copiée ; test de couverture de chaque élément des listes), `src/ui/infoDialog.ts` (fenêtre `#dialog-info`, `textContent` seulement, fermée par Retour). Une valeur hors livre (saisie libre) affiche « valeur personnelle ». Les résumés sont à relire avec le livre en cas de doute : le livre fait foi.
- Listes (0.10.0) : `src/characters/lists.ts`. **Uniquement des noms** relevés dans le livre de base (aucune description : dépôt public), testés (`characters.test.ts`). Le dernier choix « Autre (saisie libre)… » ouvre un champ pour une valeur hors livre ; une valeur hors liste s'affiche directement dans ce champ, elle n'est jamais perdue. Les défauts viennent de la voie de l'Ombre choisie (tous si aucune voie). Les vertus proposées sont les communes et celles de la culture. Le rattachement des défauts aux voies de l'Ombre suit la table du livre (4 défauts par voie).
- Limite connue : les données sont **seulement sur l'appareil** (vider les données du navigateur les efface). L'export / import JSON est prévu.

## Archive de GodHorizon (règles BRP vivantes)

Le dossier `archive/` contient les règles additionnelles, objets, oracles et réglages d'aventure du jeu de rôle solo GodHorizon (base : Basic Roleplaying, livre de base Chaosium). Tout est écrit avec mes mots, sans texte recopié. Pendant une partie, on demande une règle ou une table, Claude l'écrit dans `archive/`, et la partie continue. Format et conventions : `archive/README.md`. L'écran « Archive » de l'app (0.13.0) les lit : `src/archive/parse.ts` (lecture du Markdown, pure et testée), `src/screens/archive.ts` (écran), `src/styles/archive.css`. Les fichiers sont intégrés à la construction : une nouvelle règle arrive dans l'app à la prochaine mise en ligne.

## Dépannage

- Écran d'erreur au démarrage : bouton « Réinitialiser et recharger ».
- Pas de dés visibles : l'appareil n'a pas WebGL, un message l'indique, le jet marche quand même.
- Pas de son : vérifie « Son des dés » dans le menu ⚙ (et le volume « média » du téléphone, pas la sonnerie).
- Nouvelle version non visible : menu ⚙ → recharger, ou fermer et rouvrir l'app.

## Carnets Lonelog (0.43.0)

Troisième jeu du menu (`Lonelog` → `Carnets`) : on y écrit ses histoires de jeu de rôle solo avec la notation Lonelog (version 1.3.0, © Roberto Bisceglie, CC BY-SA 4.0 ; traduction française d'Eilir Mistwind). Le dépôt n'en copie pas le texte : il implémente la notation.

- **Un carnet = une histoire.** Gardé sur l'appareil (`myrpgapp.lonelog.carnets`), enregistré tout seul ; plafonds : 200 carnets, 5 000 lignes, 20 000 caractères par ligne.
- **Une ligne = un type** (choix de conception par défaut). La liste déroulante de la marge change le type ; l'app écrit la notation (`@ `, `d: `, `[N:…]`…) à l'export. Types : session, scène, flashback (S#a), montage (S#.#), fil parallèle (T#-S#), @ action, ? question, d: jet, -> résultat, => conséquence, balises PNJ / lieu / événement / fil conducteur / personnage / rappel (#), horloge / piste / compteur, tbl: / gen: (multilignes), narration, dialogue, bloc narratif (`\---`), note méta `( )`.
- **Saisie rapide** : Entrée → ligne suivante au type conseillé (@ → d: → =>, ? → -> → =>) ; symbole tapé en début de ligne = changement de type ; collage de plusieurs lignes lu comme du Lonelog ; boutons ▲ ▼ ↵ ＋ ✕ sur la ligne active.
- **Export** : Markdown numérique (YAML, `# titre`, `## Session`, `### S1 *contexte*`, notation dans des clôtures de code, lignes `Scènes : S1-S3` calculées) ou carnet analogique (`=== Session 1 ===`, `[Date]`…, aucune clôture). **Import** des deux formats ; une ligne non reconnue devient de la narration, rien n'est jeté. Écrire, relire, réécrire redonne le même texte (testé).
- Code : `src/lonelog/` (logique pure : `model.ts`, `numbering.ts`, `flow.ts`, `format.ts`, `parse.ts`, `sanitize.ts`, `neuf.ts`, 21 tests), `src/state/lonelog.ts`, `src/screens/lonelog.ts`, `src/styles/lonelog.css`.
- Pas encore : tirage de dés intégré aux lignes `d:` (les oracles et les fiches proposent déjà leurs jets), tables d'oracle de l'archive, recherche dans un carnet, résumé des balises (liste des PNJ / lieux), add-ons Lonelog (combat, donjon, ressources), session sans date.

## Table de jeu (0.46.0)

Quatrième écran du menu Lonelog (`Lonelog` → `Table de jeu`) : un **canevas infini** pour remplacer la table analogique du joueur, à la Tabletop Simulator mais en 2D. Pensé pour un PC hybride tactile (souris, stylet, doigts) ; sur téléphone, consultation et petites retouches.

- **Phase 1 (0.46.0)** : déplacement (glisser le fond), zoom de 10 % à 400 % (molette, Ctrl + molette / pavé tactile, pincement à deux doigts, bouton « 100 % », « Tout voir »), **notes collantes** (texte, 6 couleurs, déplacer par la barre du haut, redimensionner par le coin, dupliquer, supprimer avec confirmation si elle contient du texte), **plusieurs tables** (nouvelle, renommer, dupliquer, supprimer), enregistrement automatique avec la vue où on l'a laissée, **export / import** en fichier `.json` (l'import ajoute une table, n'écrase rien).
- **Données** : `myrpgapp.table.tables` et `myrpgapp.table.courante` dans le stockage local ; plafonds : 50 tables, 1 000 objets par table, 5 000 caractères par note.
- **Extensible** : un objet = `{ id, type, x, y, w, h, z, … }` (`src/table/model.ts`). Ajouter un type (carte avec pins, dé, fiche de personnage, lien vers un carnet Lonelog) = son type, son nettoyage dans `sanitize.ts`, son dessin dans `src/screens/table.ts`. Un objet d'un type inconnu (fichier d'une version plus récente) est conservé tel quel et réécrit sans perte.
- **Rendu** : DOM (un `div` par note dans un calque transformé en CSS), donc texte net à tous les zooms et saisie native, avec le clavier du téléphone. À revoir si une table compte des centaines d'objets lourds (cartes) : passage à un canevas ou à un rendu par morceaux.
- Code : `src/table/` (logique pure : `model.ts`, `vue.ts`, `objets.ts`, `tables.ts`, `sanitize.ts`, `fichier.ts`, 28 tests), `src/state/table.ts`, `src/screens/table.ts`, `src/styles/table.css`.
- **Phase 2 (0.47.0) : cartes et pins.** `+ Carte` (ou glisser-déposer, ou Ctrl + V) pose une image sur la table. Elle est **réduite** (côté 2048 px au plus, JPEG, visée ≈ 1 Mo, `src/ui/imageReduite.ts`) puis gardée **à part** dans IndexedDB (`myrpgapp-table` / `images`, `src/state/images.ts`) : la table (localStorage) ne contient que `imageId`, donc elle reste petite. Sans IndexedDB (navigation privée), repli en mémoire avec un avertissement. Une carte se déplace par sa barre du haut (elle porte son nom, « Renommer » dans la barre du bas), se redimensionne par le coin **en gardant ses proportions**, glisser sur l'image déplace la vue. **Pins** : (depuis 0.49.0) on glisse le petit pin de la barre d'outils sur la carte ; panneau en haut (nom, note, 6 couleurs, supprimer) ; glisser un pin le déplace, un tap l'ouvre. Un pin est en **coordonnées relatives à l'image** (0 à 1) et garde une taille lisible à tout zoom. Plafonds : 30 cartes par table, 200 pins par carte.
- **0.49.0 : menu radial, échelle et hexagones, pin à glisser, fonds.** (1) **Appui long** (450 ms, doigt ou souris immobile à 8 px près) ou **clic droit** sur une note, une carte ou un pin : menu **radial** (`src/ui/menuRadial.ts`, géométrie pure et testée dans `src/table/radial.ts`). On peut glisser vers un bouton et lever, ou lever puis toucher. Note : Couleur (sous-menu), Déplacer, Dupliquer, Devant, Supprimer ; carte : Pin ici, Grille, Renommer + les mêmes ; pin : Modifier, Couleur, Supprimer. « Déplacer » arme l'objet : le prochain glisser dessus le déplace (Échap annule). Appui long partout sur une note, y compris dans le texte (0.50.1), sauf sur la barre du haut et le coin, qui déplacent / agrandissent tout de suite ; le clic droit fonctionne aussi dans le texte. (2) **Échelle et grille** : par carte, `grille = { actif, orientation, taille, km, dx, dy }` (`src/table/grille.ts`), tout relatif à la largeur de la carte ; tracé SVG d'un seul chemin, trait de 1,5 px à tout zoom ; panneau « Grille » (1 hexagone = X km entre centres voisins, taille, décalage, orientation) ; mention de l'échelle sur la carte et largeur de la carte en km. **Orientation conseillée et par défaut : côté plat en haut** (nord et sud en un pas, quatre diagonales) ; sommet en haut disponible (est et ouest). Plafond de 6000 hexagones dessinés. (3) **Pin à glisser** : le bouton « Poser un pin » et son mode disparaissent ; une barre d'outils en haut à gauche porte un pin qu'on glisse sur la carte (fantôme qui suit le doigt, pointe 40 px au-dessus du doigt au toucher, carte visée en surbrillance). (4) **Fonds de la table** (`src/table/fond.ts`, `public/table/`) : sans texture, bois, marbre, tapis vert, tapis bleu, choisis dans Tables → Fond, par table ; textures CC0 d'ambientCG (Wood094, Marble021, Fabric034 recolorié), crédit et licence dans `public/table/LICENCE.txt`. Essayé au bureau (Playwright : appui long, clic droit, glisser-déposer du pin, grille, fond) ; pas encore sur un vrai écran tactile.
- **0.49.0 : menu radial, échelle et hexagones, pin à glisser, fonds.** (1) **Appui long** (450 ms, doigt ou souris immobile à 8 px près) ou **clic droit** sur une note, une carte ou un pin : menu **radial** (`src/ui/menuRadial.ts`, géométrie pure et testée dans `src/table/radial.ts`). On peut glisser vers un bouton et lever, ou lever puis toucher. Note : Couleur (sous-menu), Déplacer, Dupliquer, Devant, Supprimer ; carte : Pin ici, Grille, Renommer + les mêmes ; pin : Modifier, Couleur, Supprimer. « Déplacer » arme l'objet : le prochain glisser dessus le déplace (Échap annule). Pas d'appui long dans une zone de texte (il sélectionne le texte) ni sur le coin. (2) **Échelle et grille** : par carte, `grille = { actif, orientation, taille, km, dx, dy }` (`src/table/grille.ts`), tout relatif à la largeur de la carte ; tracé SVG d'un seul chemin, trait de 1,5 px à tout zoom ; panneau « Grille » (1 hexagone = X km entre centres voisins, taille, décalage, orientation) ; mention de l'échelle sur la carte et largeur de la carte en km. **Orientation conseillée et par défaut : côté plat en haut** (nord et sud en un pas, quatre diagonales) ; sommet en haut disponible (est et ouest). Plafond de 6000 hexagones dessinés. (3) **Pin à glisser** : le bouton « Poser un pin » et son mode disparaissent ; une barre d'outils en haut à gauche porte un pin qu'on glisse sur la carte (fantôme qui suit le doigt, pointe 40 px au-dessus du doigt au toucher, carte visée en surbrillance). (4) **Fonds de la table** (`src/table/fond.ts`, `public/table/`) : sans texture, bois, marbre, tapis vert, tapis bleu, choisis dans Tables → Fond, par table ; textures CC0 d'ambientCG (Wood094, Marble021, Fabric034 recolorié), crédit et licence dans `public/table/LICENCE.txt`. Essayé au bureau (Playwright : appui long, clic droit, glisser-déposer du pin, grille, fond) ; pas encore sur un vrai écran tactile.
- **0.50.0 : PDF comme carte.** `+ Carte`, glisser-déposer et Ctrl + V acceptent aussi les **PDF**. Une fenêtre demande la page (aperçu, ‹ ›, numéro) puis la page est dessinée en image (grand côté 2048 px, fond blanc) et suit exactement le chemin d'une image : réduction JPEG, banque IndexedDB, pins, grille, export / import. La bibliothèque **pdf.js** (`pdfjs-dist`, licence Apache-2.0, compatible avec un dépôt public) n'est chargée **qu'au premier PDF** (import dynamique, fichiers `pdf-*.js` et `pdf.worker.min-*.mjs` à part, ≈ 134 ko + 1,3 Mo, jamais au démarrage) ; pas d'`eval` de scripts du PDF, PDF de plus de 60 Mo refusé, protégé par mot de passe signalé. Un PDF = une page à la fois (pose-le plusieurs fois pour d'autres pages). Logique pure et testée : `src/table/pdf.ts` ; rendu : `src/ui/pdfCarte.ts`. Essayé au bureau (Playwright, PDF de 2 pages) ; non essayé sur tactile ni avec de gros PDF scannés.
- **Export / import** : le fichier passe en **version 2** et contient les images de la table (base64 ; seules celles qui servent) ; l'import redonne à chaque image un identifiant neuf (importer deux fois ne mélange rien), refuse tout ce qui n'est pas jpeg / png / webp (pas de SVG) et lit encore les fichiers de la version 1. Une carte importée sans son image montre un cadre « Image absente » et garde ses pins. Une image n'est effacée de l'appareil que si plus aucune table ne l'utilise (supprimer une carte ou une table). Taille maximale d'un fichier : 80 Mo.
- Code ajouté : `src/table/cartes.ts` (carte, pins), `src/table/images.ts` (tailles, contrôle des images, banque en mémoire), `src/state/images.ts` (IndexedDB), `src/ui/imageReduite.ts` (canvas), `src/table/cartes.test.ts` (24 tests).
- Pas encore : dés posés sur la table, fiches de personnage, liens vers les carnets, annuler / rétablir, sélection multiple, alignement sur la grille, synchronisation entre appareils (aujourd'hui : exporter puis importer), recadrage d'une carte, plusieurs images par carte (calques), pins avec icônes.

### Fiches de personnage sur la table (0.51.0)

Un panneau à gauche de la table liste les fiches de personnage joueur (celles de l'écran Personnages et les fiches BRP). On **glisse** une ligne sur la table (souris : toute la ligne ; doigt : la poignée ⠿ ; un toucher pose au milieu) : une **carte réduite** (nom, résumé) se pose. Une carte par personnage ; « Ouvrir la fiche » (ou le menu radial) ouvre la fiche complète, Retour ramène à la table. Le résumé est recopié dans la table (objet `fiche` : `jeu`, `genre` pj / pnj, `persoId`, `nom`, `lignes`) et remis à jour à chaque affichage de la table ; si la fiche est supprimée, la carte garde son dernier résumé. Le genre `pnj` est prévu dans le modèle, pas encore proposé (`src/table/fiches.ts`, testé).

## Carte : globe terrestre (0.27.0)
**Biome, saison, heure (0.42.0)** : `src/globe/epoque.ts` déduit le climat de la seule latitude (polaire, taïga, tempéré, méditerranéen, subtropical, tropical : modèle simple, aucun désert reconnu), la température au niveau de la mer (27 − 0,0074 × lat² plus ou moins 0,16 × lat selon la saison), la limite des neiges (0 °C, baisse de 6,5 °C par 1 000 m), la saison et le moment de la journée. Effets : palette du sol par climat (`appliquerBiome` dans `sol.ts`) ; arbres selon le climat (conifères, feuillus, palmiers : `propsMesh.ts`, choix dans `majObjets`) ; feuillus nus l'hiver, roux à l'automne ; conifères enneigés et sol blanc au-dessus de la limite des neiges (shader du sol, altitude lue dans le relief) ; lumière (soleil, crépuscule, clair de lune) selon la date et l'heure. Le texte sous la carte donne par exemple « tempéré · été · matin ».

**Cases jointes et eau animée (0.41.0)** : l'ancienne grille se décalait d'une ligne à l'autre (12 m à 45° de latitude, de plus en plus loin du méridien 0), d'où des contours doublés. La grille est maintenant découpée en fuseaux de 2° de longitude ; dans chaque fuseau les cases se pavent exactement (projection sinusoïdale centrée sur le fuseau, `src/globe/hexa.ts`) ; l'identifiant d'une case est (fuseau, ligne, colonne) ; coupure visible à chaque limite de fuseau. L'eau est dessinée par un shader (`ajouterEau` dans `src/globe/inclinee.ts`, masque d'eau adouci produit par `styliserAvecEau`) : vagues animées (environ 30 images par seconde, seulement quand de l'eau est visible), reflet du ciel selon l'angle de vue, reflet du soleil, écume sur les rives, rives plus claires. **Époque (0.40.2)** : voir `src/globe/epoque.ts` : bâti, cultures, routes, soleil et saison selon la date du monde ; modèle simple de l'auteur, pas une donnée historique.

**Chargement des tuiles (0.40.1)** : correction de tuiles « oubliées » (les tuiles d'objets mises en file puis abandonnées quand la vue bougeait n'étaient jamais redemandées), fenêtre de sol agrandie de 5 × 5 à 7 × 7 tuiles, tuiles du centre demandées d'abord, trois nouveaux essais (1,5 s, 4 s, 9 s) en cas d'échec, tuiles de sol redessinées gardées en mémoire (120 au plus). Une double flèche circulaire clignotante (↻, couche HTML `.globe-attente`) marque chaque case dont la tuile de sol ou d'objets n'est pas encore là.

**Textures du sol (0.40.0)** : chaque sol a sa texture, calculée par le programme au moment du redessin (`texturer` dans `src/globe/sol.ts`, bruit déterministe en coordonnées du monde, donc raccordé d'une tuile à l'autre) : canopée de la forêt (taches et ombres), herbe, champs en parcelles de teintes variées avec sillons orientés, rangs de vigne, reflets de l'eau, toits rouges et gris du bâti, bruyère, sable, roche, terre. Le relief est à l'échelle réelle (le coefficient 2,5 de 0.39.0 est retiré).

**Vue inclinée et relief (0.39.0)** : sous 25 km de large, la vue passe en perspective inclinée de 42° (`src/globe/inclinee.ts`, Three.js, orientée nord). Le sol est un maillage de 128 × 128 carrés qui porte le relief réel : altitudes lues dans les tuiles Terrarium (`elevation-tiles-prod` sur Amazon S3 ; sources SRTM, NASA, etc., voir https://github.com/tilezen/joerd/blob/master/docs/attribution.md), niveau 7 à 13, à l'échelle réelle (`src/globe/relief.ts`). La texture est le sol redessiné d'OpenStreetMap, adouci (deux passes 1-2-1) pour un aspect peint. Les objets 3D se posent sur le relief, les contours des cases sont tracés en 3D sur le relief (cachés derrière les reliefs), de la brume cache le lointain. Villes, point bleu, mesure et échelle sont projetés avec la même caméra. Limites : pas de rotation de la vue ; la mosaïque du sol couvre un peu moins loin sur grand écran (bords étirés dans la brume) ; les montagnes sont du relief, pas des modèles 3D.

**Sol redessiné et objets 3D (0.38.0)** : sous 25 km de large, le sol est redessiné d'après les tuiles `tile.openstreetmap.org` (niveau 10 à 16 selon le zoom ; jamais affichées telles quelles) : chaque pixel est classé d'après les couleurs de la carte standard, texte et contours sont effacés par les voisins, routes et cours d'eau restent à leur place (`src/globe/sol.ts`, `terrainHexa.ts`). Les objets 3D (arbres, maisons, pieds de vigne, buissons, rochers, meules) sont placés d'après les types de sol des tuiles de niveau 13 (`src/globe/props.ts`, placement déterministe) et fabriqués en code (`src/globe/propsMesh.ts` : aucune ressource externe, aucune licence). Rendu 3D instancié, vue de dessus avec hauteur inclinée. Visibles quand une case fait au moins 12 px de rayon. Le satellite revient si OpenStreetMap ne répond pas. Les pictogrammes 2D de 0.37.0 sont retirés.

**Mesure (0.35.0)** : bouton Mesure sous la barre du globe ; voir la version 0.35.0 ci-dessus.

Première étape de la carte repensée : un globe en 3D apparente (projection orthographique, d3-geo) qu'on tourne au doigt ou à la souris, avec le point bleu de ta position réelle (géolocalisation, non enregistrée). Photo de la Terre en basse définition (NASA Blue Marble, domaine public, `public/globe/terre-2048.jpg`, 2048×1024) ; frontières Natural Earth via world-atlas ; noms de pays en français. Zoom maximal : un pays, avec son nom et sa frontière. Hors ligne : les données sont dans l'app. L'ancienne carte (0.25.0) reste sur la branche `archive-carte-0.25.0`. **Localités (0.33.0)** : à partir de 40×, les localités viennent de GeoNames (https://www.geonames.org, CC BY 4.0, via le paquet npm all-the-cities, MIT) : 135 233 localités d'au moins 1 000 habitants, en 841 petits fichiers par carré de 5° (`public/localites/ix_iy.json`, 4,7 Mo en tout, chargés à la demande) faits par `scripts/localites-convertir.mjs` ; 2 000 habitants et plus de 40× à 80× (0.33.1), 1 000 et plus au-delà.

**Dernier niveau (0.32.0)** : zoom jusqu’à 3 km de largeur d’écran, soit 3 cases (0.37.1) ; grille d’hexagones (1 km de centre à centre) dès 25 km de large (`src/globe/hexa.ts`, lignes espacées de 866 m, cases de 1 km de large corrigées par cos(latitude)) = dernier niveau du globe avant la future carte hexagonale (cases de 1 km de rayon, pas encore faite) ; de 40× à 160×, toutes les localités du fichier Natural Earth (7 342) ; échelle en km (`echelle` dans `src/globe/villes.ts`).

**Villes (0.31.0)** : à partir de 3× de zoom, grandes villes et capitales (Natural Earth, lieux habités, domaine public, 4 205 villes de 100 000 habitants ou capitales, `public/villes/villes.json` fait par `scripts/villes-convertir.mjs`), de plus en plus nombreuses en zoomant, noms français, sans chevauchement (`src/globe/villes.ts`). Cachées sur les cartes historiques.

**Texture fine (0.30.3)** : source préférée Sentinel-2 cloudless 2020 d'EOX (`https://tiles.maps.eox.at/…`, niveau jusqu'à 12, ~10 m par pixel ; « Sentinel-2 cloudless – https://s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2020) », CC BY-NC-SA 4.0 : **usage non commercial**), repli automatique sur NASA GIBS si ses tuiles échouent ; la ligne d'information du globe dit quelle source est utilisée. Ancienne description (0.30.1) : : de près (zoom ≥ 2,5×), des tuiles satellite NASA GIBS « Blue Marble Next Generation » (niveaux 2 à 8, environ 500 m par pixel, `src/globe/tuiles.ts`) couvrent la zone visée, assemblées en mosaïque 5×5 et plaquées sur la sphère par un shader ; hors réseau, il reste la photo de base. Géométrie vérifiée avec des tuiles de relief simulées ; **adresse GIBS non testée depuis le conteneur** (hôte bloqué) : à valider sur le téléphone.

**Régions (0.30.0)** : zoom jusqu'à 40×, et à partir de 10× on voit les subdivisions du seul pays au centre (régions, départements, États, provinces : premier niveau administratif de Natural Earth, domaine public) avec le nom de celle du centre ; fichiers `public/regions/<pays>.json` (un par pays, chargés à la demande, 4,6 Mo en tout) faits par `scripts/regions-convertir.mjs`. Pas de régions sur les cartes historiques.

**Date du monde (0.29.0)** : menu ⚙ « Date du monde » ou bouton Date ; frontières et noms suivent la date (carte historique la plus proche avant la date, 59 cartes de -123000 à 2012, puis frontières actuelles ; futur = frontières actuelles). Données : [aourednik/historical-basemaps](https://github.com/aourednik/historical-basemaps), licence GPL-3.0 (à vérifier pour un dépôt public), converties en TopoJSON léger par `scripts/histoire-convertir.mjs` dans `public/histoire/` ; noms en anglais tels que dans la source. Document de départ : [docs/carte-du-monde.md](docs/carte-du-monde.md).

## Feuille de route

1. Fiches de personnages : export / import JSON, portrait, Épuisé automatique selon l'endurance (à valider avec le livre).
2. Oracles avec jets.
3. Choix de la teinte par jeu, autres jeux et dés.
4. Partage entre utilisateurs (nécessitera Supabase).
5. Accessibilité à compléter.

## Versions

Ne jamais modifier les numéros à la main : `node scripts/bump-version.mjs patch|minor|major "note"`, puis `node scripts/bump-version.mjs --check`.
