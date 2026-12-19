// Tests des adversaires posés sur la table.
import { describe, expect, it } from 'vitest';
import { garderAdversairesExistants, nettoyerAdversairesPoses, poserAdversaire } from './adversaires';

describe('adversaires posés', () => {
  it('pose devant, à la taille standard, centré', () => {
    const l = poserAdversaire([], 'a', 'c1', { x: 100, y: 50 }, 2000, 5); expect(l).toHaveLength(1); expect(l[0]?.z).toBe(6); expect(l[0]?.x).toBeCloseTo(100 - (l[0]?.w ?? 0) / 2);
  });
  it('nettoie sans erreur et garde seulement les copies existantes', () => {
    expect(nettoyerAdversairesPoses('x')).toEqual([]); expect(nettoyerAdversairesPoses([{ type: 'adversaire' }, { type: 'adversaire', id: 'a', copieId: 'c1', x: 'oups' }])).toHaveLength(1);
    const l = poserAdversaire(poserAdversaire([], 'a', 'c1', { x: 0, y: 0 }, 1000, 0), 'b', 'c2', { x: 0, y: 0 }, 1000, 1);
    expect(garderAdversairesExistants(l, new Set(['c2'])).map((o) => o.id)).toEqual(['b']);
  });
});
