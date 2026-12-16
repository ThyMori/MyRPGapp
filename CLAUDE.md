# CLAUDE.md : MyRPGapp

Table de jeu de rôle (PWA) : un canevas infini + un volet de menu à gauche. Cercle privé, données sur l'appareil. Dépôt public : pas de texte de règles copié.

## Historique
Repartie de zéro en 0.64.0 à la demande de Thierry (2026-12-16) : on ajoute les fonctions une par une, selon ses besoins du moment, et rien au-delà de ce qu'il demande. L'ancienne app (dés 3D, fiches, oracles, Lonelog, cartes, globe, fenêtres flottantes…) est dans le commit `57c94ec` (0.63.0, historique de main ; tag `avant-reset-2026-12-16` à poser si absent) : y piocher du code si besoin (`git show 57c94ec:chemin`).

## Pile
TypeScript + Vite + Vitest, polices @fontsource auto-hébergées. Hébergement : GitHub Pages en mode « GitHub Actions » (`.github/workflows/pages.yml` = contrôle de version + tests + build), domaine myrpgapp.thierry-morin.com (`public/CNAME`). Netlify en pause. Pas de base de données. Détails dans le README.

## Structure
- `src/table/etat.ts` (état sérialisable : fonds, vue, volet ; `nettoyerEtat`) et `src/table/vue.ts` (géométrie) : purs, testés, sans DOM. Garder les données de la table sérialisables et séparées de l'affichage (futur VTT multi-joueurs, en live avec ses enfants).
- `src/screens/table.ts` (DOM de la table, gestes), `src/ui/volet.ts` (volet de gauche). Objets futurs : dans `#table-monde`.
- Stockage : `src/state/storage.ts`, clés `myrpgapp.*`. Ne jamais effacer les anciennes clés (données de l'ancienne app). La table utilise `myrpgapp.table-vierge`.
- Tout nouveau fichier public est ajouté à la liste `COQUILLE` de `public/sw.js`.

## Conventions
- Textes en français, tutoiement. Chaque ligne de code commentée en français.
- Logique pure sans DOM ni réseau, testée dans `src/**/*.test.ts`. Un fichier par fonction.
- Couleurs uniquement en variables CSS (`src/styles/tokens.css`).
- Jamais d'innerHTML avec du texte de l'utilisateur.
- Usage visé : PC hybride tactile et téléphone Android : gestes tactiles et souris, zones tactiles de 44 px.
- Ergonomie : message unique (toast), filet de démarrage 8 s (index.html).

## Versions
x.y.z, incrémenté à chaque livraison avec `node scripts/bump-version.mjs patch|minor|major "notes"` (jamais à la main). `--check` avant le commit.

## À chaque livraison
README (section de la fonction + version), CHANGELOG (par le script), rapport en 5 points (version, Supabase oui/non, testé / non testé, choix à corriger, comment tester). Règle de Thierry : fusionner directement dans main dès que c'est prêt.
