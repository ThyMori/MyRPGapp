// Tests de la sélection multiple (pure).
import { describe, expect, it } from 'vitest';
import { ajouter, basculer, choisies, dansRect, deplacerGroupe, echellerGroupe, garderExistants, rectEntre } from './selection';
import type { Rect4 } from './alignement';

const bs: Rect4[] = [{ id: 'a', x: 0, y: 0, w: 100, h: 100 }, { id: 'b', x: 200, y: 0, w: 100, h: 100 }, { id: 'c', x: 50, y: 50, w: 400, h: 400 }];

describe('sélection', () => {
  it('rectangle dans tous les sens', () => { expect(rectEntre({ x: 10, y: 20 }, { x: 0, y: 0 })).toEqual({ x: 0, y: 0, w: 10, h: 20 }); });
  it('prend ce qui est entièrement dedans', () => {
    expect(dansRect(bs, { x: -10, y: -10, w: 320, h: 120 })).toEqual(['a', 'b']); // la grande carte c dépasse : pas prise
    expect(dansRect(bs, { x: 10, y: 10, w: 50, h: 50 })).toEqual([]); // a dépasse le rectangle
  });
  it('bascule, ajoute sans doublon, garde les existants', () => {
    expect(basculer(['a'], 'b')).toEqual(['a', 'b']); expect(basculer(['a', 'b'], 'a')).toEqual(['b']);
    expect(ajouter(['a'], ['a', 'b'])).toEqual(['a', 'b']);
    expect(garderExistants(['a', 'zz'], bs)).toEqual(['a']);
    expect(choisies(bs, ['b', 'a']).map((b) => b.id)).toEqual(['a', 'b']);
  });
  it('déplace le groupe', () => { expect(deplacerGroupe(bs, 5, -5)[1]).toMatchObject({ x: 205, y: -5, w: 100 }); expect(deplacerGroupe(bs, NaN, 1)[0].x).toBe(0); });
  it('agrandit le groupe autour du coin haut gauche', () => {
    const r = echellerGroupe([bs[0], bs[1]], 2); expect(r[0]).toMatchObject({ x: 0, w: 200, h: 200 }); expect(r[1]).toMatchObject({ x: 400, w: 200 });
    expect(echellerGroupe(bs, -1)[0].w).toBe(100); // facteur absurde : neutre
  });
});
