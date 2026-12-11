# Carte du monde de GodHorizon : proposition

Objectif : une carte du **monde entier**, jamais chargée en entier, qui se remplit autour du personnage au fil de ses déplacements, tirée d'OpenStreetMap (et de données de relief et de climat) puis **convertie en hexagones** pour le jeu. Inspiration visuelle : Civilization IV et V. Niveau « Voyage » d'abord ; village et intérieurs plus tard.

## 1. La grille : H3, résolution 8
Aujourd'hui la grille est locale (hexagones de 250 m autour d'une origine, géométrie aplatie). Elle ne couvre ni la Terre ni le changement d'origine. On passe à **H3** (grille hexagonale mondiale d'Uber, bibliothèque `h3-js`).

Mesures prises avec la bibliothèque :

| Résolution | Arête | Aire | Rôle prévu |
|---|---|---|---|
| 7 | 1,4 km | 5,2 km² | zoom très éloigné (aperçu du monde) |
| **8** | **0,53 km** | **0,74 km²** | **case de voyage** (centre à centre : environ 0,9 km) |
| 9 | 0,20 km | 0,105 km² | zoom local (proche de nos 250 m actuels) |
| 10 | 76 m | 0,015 km² | village, rues |
| 11 | 29 m | 0,002 km² | bâtiments, intérieurs |

Pourquoi H3 : chaque case a un **identifiant mondial stable** (la clé du cache et des sauvegardes, indépendante de l'origine), des voisins et des distances exacts (`gridDisk`, `gridDistance`, `gridPathCells`), et une hiérarchie parent/enfants (une case de niveau 8 contient 7 cases de niveau 9, 49 de niveau 10) qui relie les niveaux Voyage et Village. Limites connues : 12 pentagones par résolution (placés presque tous en mer, ils ont 5 voisins : le code doit l'accepter) et une orientation des hexagones qui change d'une face de l'icosaèdre à l'autre (invisible en jeu, mais le dessin ne peut plus supposer « pointe en haut »).

Coût mesuré : 1 µs par conversion point → case, 2 µs par contour. Conséquence pour le dessin : on ne convertit pas chaque pixel ; on dessine les polygones des cases visibles dans une **image d'identifiants** (une couleur par case), puis le rendu continu actuel (frontières déformées, textures, relief ombré) lit cette image.

## 2. Les données : une fiche par case, calculée à la demande
Pour chaque case de niveau 8, une petite fiche (environ 40 octets) :
- **sols** : parts d'eau, forêt, champs, prairie, marais, bâti, friche, roche (en pour cent) ;
- **relief** : altitude moyenne, minimale, maximale (donc pente et « montagne ») ;
- **eau** : présence et type de cours d'eau, côte ;
- **voies** : route, chemin, voie ferrée qui traversent ;
- **habitat** : nombre de bâtiments, lieu nommé (hameau, village, ville) ;
- **climat** : température et pluie moyennes estimées (altitude, latitude), météo réelle ensuite ;
- **date de calcul** et version du calcul.

Sources, de la plus à la moins sûre :
1. **Relief** : tuiles Terrarium (déjà utilisées, joignables).
2. **OpenStreetMap par tuiles vectorielles** (OpenFreeMap, schéma OpenMapTiles : occupation du sol, eau, routes, bâtiments, lieux, sommets). C'est la voie qui passe à l'échelle depuis un navigateur : pas de requête par case, tuiles en cache HTTP, hors-ligne possible. Overpass reste le repli pour les détails (bâtiments, rivières), comme aujourd'hui.
3. **Occupation du sol mondiale** (ESA WorldCover, 10 m) comme repli là où OSM est vide (forêts et champs non cartographiés).
4. **Climat** : estimation locale d'abord, météo réelle (Open-Meteo) pour le temps qu'il fait.

Aucune de ces sources (sauf le relief) n'est joignable depuis l'environnement où je développe : la lecture OpenStreetMap ne pourra être validée que sur ton téléphone.

## 3. Chargement progressif
- Anneau chargé autour du personnage : rayon 6 cases au démarrage, anticipation à 10 quand il approche du bord.
- File d'attente unique, une tuile à la fois, annulée si le personnage s'éloigne ; échec = case en « données indisponibles » (couleur du relief) et nouvelle tentative plus tard.
- Cache **IndexedDB** (pas localStorage : trop petit ; voir « Hors ligne » ci-dessous) : fiches par identifiant H3, tuiles agrégées, avec date. Une zone déjà visitée se recharge sans réseau.
- Une zone se recalcule seulement si la version du calcul change ou à la demande.

## 3 bis. Hors ligne (exigence de Thierry)
La carte de voyage doit marcher **sans réseau**. Principe : tout ce que le jeu lit est une fiche de case stockée sur l'appareil ; le réseau ne sert qu'à la remplir à l'avance.

- **Paquets de région** : depuis l'écran Carte, « Télécharger cette région » (rayon de 25, 50 ou 100 km autour du personnage, ou un département/une région choisie dans une liste). L'application calcule et enregistre les fiches de toutes les cases de niveau 8 de la zone, avec une barre de progression, reprise possible après une coupure, et un bouton « Supprimer ce paquet ».
- **Taille** : environ 40 octets par case et 0,74 km² par case. Un rayon de 50 km (7 800 km²) fait environ 10 500 cases, soit 0,5 Mo ; la Gironde (10 000 km²) environ 14 000 cases ; la France entière environ 750 000 cases, soit 30 Mo. Le monde entier ne tiendrait pas (plusieurs Go de terres émergées) : on télécharge par zones, et l'anneau progressif (§3) reste le comportement par défaut quand il y a du réseau.
- **Hors paquet et sans réseau** : la case est dessinée en « données indisponibles » (couleur du relief si les tuiles de relief sont en cache, sinon uniforme) et reste jouable : les jets de voyage utilisent une difficulté moyenne. Rien ne bloque le jeu.
- **Stockage** : IndexedDB pour les fiches ; cache de l'application (service worker, déjà en place) pour le code, la bibliothèque H3 et les polices ; tuiles de relief gardées dans le cache avec la même zone. On demande au navigateur un stockage persistant pour qu'il ne les efface pas.
- **Détails fins (bâtiments un à un, rivières, rues)** : ils pèsent beaucoup plus. Ils sont téléchargés avec le paquet seulement si on coche « avec les détails locaux » et pour un rayon plus petit (par exemple 10 km), sinon ils se chargent à la demande quand il y a du réseau.
- **Mise à jour** : un paquet garde sa date et la version du calcul ; on peut le rafraîchir. Une partie en cours n'est jamais modifiée sous les pieds du joueur : le brouillard « mémoire » garde ce que le personnage avait vu.
- **Licence** : les données viennent d'OpenStreetMap (licence ODbL). L'application affiche « © les contributeurs d'OpenStreetMap », et les paquets restent sur l'appareil : le dépôt public ne contient aucune donnée de carte.
- **Sauvegarde** : la progression (position, brouillard, temps de jeu) reste dans le stockage de l'appareil et s'exporte à part des paquets.

## 4. Brouillard de guerre, trois états
1. **Inconnue** : noire (ou dessinée au parchemin si une carte manuscrite la couvre).
2. **Mémoire** : déjà vue, assombrie selon le temps de jeu écoulé depuis la visite (ce qu'on y a laissé a pu changer) ; le détail vu alors est gardé, pas la réalité d'aujourd'hui.
3. **Visible** : dans le champ de vision du personnage, claire et à jour.
La table devient : identifiant H3 → date de jeu de la dernière visite.

## 5. Déplacement
Le voyage tracé et ses jets par étape restent, avec la distance et la difficulté tirées de la fiche de la case (sol, pente, route, eau) au lieu du seul dénivelé. Il faudra rééquilibrer le temps de base : une case de niveau 8 fait environ 0,9 km (environ 15 à 20 min à pied).

## 6. Dessin façon Civilization
Le rendu continu actuel est gardé : couleurs fondues, relief ombré, forêts d'arbres, rivières lissées, montagnes, collines, maisons. Ajouts : littoral net, **niveaux de détail** (aperçu du monde en niveau 7 quand on dézoome, niveau 8 en voyage, niveau 9 en zoom local), fleuves tracés depuis les tuiles vectorielles, villes selon le nombre de bâtiments.

## 7. Étapes proposées
1. **Grille H3 (faite en 0.24.0)** : position, voisins, distances, brouillard et trajet en identifiants H3, conversion de la sauvegarde actuelle, dessin par image d'identifiants. La carte reste jouable à l'identique, partout sur Terre.
2. **Fiches de cases** : relief, puis OpenStreetMap par tuiles vectorielles, cache IndexedDB, chargement progressif, **paquets de région hors ligne** (téléchargement, progression, suppression).
3. **Dessin** : niveaux de détail, littoral, fleuves, villes.
4. **Niveau Village** : cases de niveau 10 et 11 sous une case de voyage, plan de rues et bâtiments OSM vu d'en haut, puis intérieurs générés.

## 7 bis. État après l'étape 1 (0.24.0)
- Position, brouillard, trajet, cartes manuscrites, sols et altitudes sont des identifiants de cases H3 de résolution 8 (`src/monde/grille.ts`). Les sauvegardes de l'ancienne grille de 250 m sont converties au premier lancement (`src/monde/ancien.ts`).
- Les mètres servent toujours au dessin, autour de l'origine de l'aventure (projection plane : précise à quelques dizaines de kilomètres de l'origine). Pour de très longs voyages, il faudra recentrer ce repère ; les rivières et bâtiments lus sont encore rattachés à l'origine.
- Le dessin cherche la case la plus proche de chaque point d'échantillonnage (maillage des centres des cases visibles) au lieu de convertir chaque pixel : pas de coût H3 par pixel.
- Les sols lus sont gardés par case H3 (`carte.sols.h3`) et valent pour toutes les cartes. La lecture OpenStreetMap passe encore par Overpass, par morceaux de 49 cases (case parente de résolution 6).
- Réglages à revoir en jouant : 20 minutes de base par case de 0,9 km, seuils de pente doublés (20 / 60 / 120 m).

## 8. Risques
- Dépendance `h3-js` : environ 550 ko (non compressé), à surveiller pour la première ouverture hors-ligne.
- Réécriture de l'écran Carte (logique de grille, dessin) : on la fait en une livraison pour ne pas avoir deux grilles.
- Quota et disponibilité des serveurs publics de tuiles : prévoir le repli et un cache généreux.
- Les 250 m actuels deviennent le niveau 9 : les sauvegardes sont converties (centre de chaque ancienne case → case H3 de niveau 8 qui le contient).
