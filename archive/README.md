# Archive de GodHorizon (jeu de rôle solo, règles BRP)

Cette archive est **vivante** : pendant une partie, Thierry demande une règle, un objet, un véhicule ou une table d'oracle ; Claude l'écrit ici et la partie continue.

> Dépôt public : tout est écrit **avec mes mots**. Aucun texte du livre de base BRP (Chaosium) n'est copié. Le livre fait foi : en cas de doute, on suit le livre et on corrige ici.

## Organisation

| Dossier | Contenu |
|---|---|
| `regles/` | Règles additionnelles, écrites en vocabulaire BRP (jets de compétence, jets de caractéristique × 5, réussite spéciale, critique, maladresse, points de vie, points de pouvoir) |
| `oracles/` | Tables d'oracle. Chacune dit sa zone, sa source et sa date si elle repose sur des données réelles |
| `objets/` | Objets, outils, armes, vêtements, véhicules |
| `monde/` | Réglages d'une aventure : époque, ton, options (temps erratique, dérive…) |

## Format d'un fichier

Un fichier Markdown, avec un en-tête entre `---` :

```
---
titre: Nom court
type: regle | oracle | objet | vehicule | monde
version: 1
date: 2026-12-11
sources: où ça vient (livre de base BRP p. ?, OSM, Agreste…) ou « création »
options: (facultatif) à quelle aventure ça s'applique
---
```

Puis le texte. Une table d'oracle pondérée se note en liste `- poids : issue`, la somme des poids valant 100 si on tire au d100.

## Règles d'écriture
- Une règle = un fichier court (une page au plus), avec un exemple de jeu.
- Chaque changement monte `version` et se note dans `historique` en bas du fichier.
- Ce qui vient d'une donnée réelle donne sa source et sa date. Ce qui est inventé est marqué « création ».
- Séparer le **vrai** (source), le **plausible** (déduit) et l'**inventé**.
