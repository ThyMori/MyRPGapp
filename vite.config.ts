// Réglages de Vite (outil qui assemble l'app) et de Vitest (outil qui lance les tests).
import { defineConfig } from 'vitest/config'; // defineConfig apporte l'autocomplétion pour les deux outils

export default defineConfig({
  // Le site est servi à la racine de myrpgapp.thierry-morin.com, donc la base est "/".
  base: '/',
  build: {
    // Dossier produit par "npm run build" et publié sur GitHub Pages.
    outDir: 'dist',
  },
  test: {
    // Les tests vivent à côté du code, dans des fichiers *.test.ts.
    include: ['src/**/*.test.ts'],
    // Environnement Node : la logique testée n'a besoin ni du navigateur ni du DOM.
    environment: 'node',
  },
});
