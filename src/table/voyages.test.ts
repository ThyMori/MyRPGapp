// Tests des voyages posés sur la table.
import { describe, expect, it } from 'vitest';
import { garderVoyagesExistants, nettoyerVoyagesPoses, poserVoyage } from './voyages';
import { nettoyerEtat } from './etat';

describe('voyages posés', () => {
  it('pose centrée, devant les autres', () => {
    const l = poserVoyage([], 'o', 'v', { x: 100, y: 50 }, 1000, 3);
    expect(l).toHaveLength(1); expect(l[0]?.z).toBe(4); expect(l[0]?.x).toBeCloseTo(100 - (l[0]?.w ?? 0) / 2);
  });
  it('nettoyage : types inconnus, doublons et nombres absurdes', () => {
    const l = nettoyerVoyagesPoses([{ id: 'a', type: 'voyage', voyageId: 'v', x: 'x', w: 1e9 }, { id: 'a', type: 'voyage', voyageId: 'v' }, { id: 'b', type: 'fiche', voyageId: 'v' }, { id: 'c', type: 'voyage' }, 4]);
    expect(l).toHaveLength(1); expect(l[0]?.x).toBe(0); expect(l[0]?.w).toBeLessThanOrEqual(20000);
    expect(nettoyerVoyagesPoses('non')).toEqual([]);
  });
  it('un voyage supprimé de la bibliothèque disparaît de la table', () => {
    const l = poserVoyage(poserVoyage([], 'o1', 'v1', { x: 0, y: 0 }, 1000, 0), 'o2', 'v2', { x: 0, y: 0 }, 1000, 0);
    expect(garderVoyagesExistants(l, new Set(['v2'])).map((o) => o.id)).toEqual(['o2']);
  });
  it("l'état de la table garde les voyages et accepte un ancien état sans voyages", () => {
    expect(nettoyerEtat({}).voyages).toEqual([]);
    expect(nettoyerEtat({ voyages: [{ id: 'a', type: 'voyage', voyageId: 'v' }] }).voyages).toHaveLength(1);
  });
});
