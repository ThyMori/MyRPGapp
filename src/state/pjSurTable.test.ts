import { describe, expect, it } from 'vitest';
import { definirPjSurTable, nomsPjSurTable } from './pjSurTable';

describe('PJ posés sur la table', () => {
  it('est vide sans table ou avec des personnages inconnus', () => {
    definirPjSurTable(() => ['inconnu']); // aucun perso de ce nom en bibliothèque
    expect(nomsPjSurTable()).toEqual([]);
  });
});
