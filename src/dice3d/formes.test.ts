// Tests des formes de dés : nombre de faces, valeurs, faces opposées.
import { describe, expect, it } from 'vitest'; // outils de test
import { tetraCoins, tetraSommets } from './faces'; // d4
import { FORMES } from './formes'; // formes
import type { DieKind } from './layout'; // types

describe('formes de dés', () => {
  const attendu: [DieKind, number][] = [['d2', 6], ['d4', 4], ['d6', 6], ['d8', 8], ['d20', 20], ['feat', 12], ['d12', 12], ['units', 10]];
  for (const [k, n] of attendu) {
    it(`${k} a ${n} faces à plat, à même distance du centre`, () => {
      const f = FORMES[k].faces();
      expect(f.length).toBe(n);
      const d = f[0].normal.dot(f[0].center);
      for (const x of f) expect(x.normal.dot(x.center)).toBeCloseTo(d, 3);
    });
  }
  it('d8 et d20 : toutes les valeurs 1..n, opposées complémentaires', () => {
    for (const [k, n] of [['d8', 8], ['d12', 12], ['d20', 20]] as [DieKind, number][]) {
      const f = FORMES[k].faces();
      const v = FORMES[k].valeurs(f) as number[];
      expect([...v].sort((a, b) => a - b)).toEqual(Array.from({ length: n }, (_, i) => i + 1));
      f.forEach((x, i) => { const j = f.findIndex((y) => y.normal.dot(x.normal) < -0.999); expect(v[i] + v[j]).toBe(n + 1); });
    }
  });
  it('d4 : 4 sommets numérotés, 3 coins par face', () => {
    expect(tetraSommets().map((s) => s.n)).toEqual([1, 2, 3, 4]);
    const coins = tetraCoins(FORMES.d4.faces());
    for (const c of coins) expect(c.length).toBe(3);
  });
});
