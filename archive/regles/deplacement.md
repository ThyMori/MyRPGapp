---
titre: Voyage et déplacement
type: regle
version: 1
date: 2026-12-11
sources: création, inspirée du principe du voyage de L'Anneau Unique (trajet tracé, un jet par étape) ; à confronter avec le livre de base BRP (jets de caractéristique, Orientation)
options: terrain d'après le relief ; sols OSM (forêt, marais, champs, eau) à venir
---
# Voyage et déplacement

On ne se déplace pas d'un geste : on **trace un trajet** sur la carte, puis on le **joue**.

## Le trajet
- Une case fait 250 m de rayon. À pied et sans difficulté, une case prend **20 minutes**.
- On trace jusqu'à 12 cases à la suite, chacune voisine de la précédente.
- On ne planifie pas dans l'inconnu : le trajet peut finir sur **une seule case noire** (jamais de case tracée au-delà). Une fois sur place, tu vois autour de toi et tu traces la suite.
- Le trajet est coupé en **étapes** : tant que la difficulté des cases reste la même, c'est la même étape.

## Difficulté d'une case
Elle dépend du dénivelé en entrant dans la case (une descente compte pour la moitié).

| Difficulté | Dénivelé | Temps de la case | Malus au jet |
|---|---|---|---|
| Facile | moins de 10 m | ×1 | 0 |
| Moyen | 10 à 29 m | ×1,5 | −10 |
| Difficile | 30 à 59 m | ×2 | −25 |
| Très difficile | 60 m et plus | ×3 | −40 |

Le **sol** (lu dans OpenStreetMap) ajoute des crans de difficulté à celle de la pente, sans dépasser « très difficile » :

| Sol | Cran en plus |
|---|---|
| Eau (rivière, lac) | +3 |
| Marais | +2 |
| Forêt, friche | +1 |
| Champs, prairie, bâti | 0 |

Un **chemin ou une route** qui traverse la case enlève un cran (sauf sur l'eau). Sans réseau, seule la pente compte.

## Le jet d'étape
Un d100 par étape. Chance = la meilleure de **CON × 5** (endurance) et **Orientation**, moins le malus de difficulté, moins le malus de lumière : Jour 0, Aube et Crépuscule −10, Nuit −20.

| Issue | Effet |
|---|---|
| Critique ou spéciale | temps de l'étape × 0,75 |
| Réussite | temps normal |
| Échec | temps × 1,5 |
| Maladresse | temps × 2, et tu **t'égares** : tu ne fais que la première case, le trajet s'arrête |

## À faire valoir à la table
- Un échec peut aussi coûter de la fatigue ou déclencher une rencontre : le conteur décide, ou tire sur l'oracle de la région.
- Les valeurs sont à régler en jouant : on les change ici (le code de l'ancienne carte est sur la branche `archive-carte-0.25.0`, dans `src/carte/voyage.ts`).
