// Tests de la liste des jeux.
import { describe, expect, it } from 'vitest'; // outils de test
import { GAMES, gameOfScreen } from './games'; // fonctions testées
import { SCREENS } from './state/settings'; // écrans de l'app

describe('GAMES', () => {
  it('range chaque écran dans un seul jeu', () => {
    for (const s of SCREENS) expect(GAMES.filter((g) => g.screens.includes(s))).toHaveLength(1); // ni orphelin ni doublon
  });
  it('a une page d’accueil qui appartient au jeu', () => {
    for (const g of GAMES) expect(g.screens).toContain(g.home); // accueil dans ses propres écrans
  });
});

describe('gameOfScreen', () => {
  it('retrouve le jeu d’un écran', () => {
    expect(gameOfScreen('archive').id).toBe('generique'); // l'archive est au Générique
    expect(gameOfScreen('lonelog').id).toBe('generique'); // les carnets aussi
    expect(gameOfScreen('characters').id).toBe('tor'); // les fiches sont à L'Anneau Unique
  });
  it('replie sur le premier jeu pour un écran inconnu', () => {
    expect(gameOfScreen('nimporte-quoi').id).toBe('tor'); // repli
  });
});
