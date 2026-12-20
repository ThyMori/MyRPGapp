// Tests des feuilles d'oracle posées sur la table.
import { describe, expect, it } from 'vitest';
import { garderOraclesExistants, hauteurOracle, nettoyerOraclesPoses, ORACLE_W_DEPART, ORACLE_W_MAX, poserOracle, retirerOracle, zoomerOracle } from './oraclesPoses';

describe('feuilles d\'oracle posées', () => {
  it('pose au centre, devant', () => {
    const l = poserOracle([], 'a', 'o1', { x: 1000, y: 500 }, 4);
    expect(l).toHaveLength(1); expect(l[0].z).toBe(5); expect(l[0].x + l[0].w / 2).toBe(1000); expect(l[0].y + hauteurOracle(l[0]) / 2).toBe(500);
  });
  it('le zoom garde le centre et reste borné', () => {
    const o = poserOracle([], 'a', 'o1', { x: 0, y: 0 }, 0)[0];
    const g = zoomerOracle(o, 1.5); expect(g.w).toBeCloseTo(ORACLE_W_DEPART * 1.5); expect(g.x + g.w / 2).toBeCloseTo(0);
    expect(zoomerOracle(o, 1000).w).toBe(ORACLE_W_MAX); expect(zoomerOracle(o, NaN).w).toBe(o.w);
  });
  it('retire et garde seulement les oracles existants', () => {
    const l = poserOracle(poserOracle([], 'a', 'o1', { x: 0, y: 0 }, 0), 'b', 'o2', { x: 0, y: 0 }, 1);
    expect(retirerOracle(l, 'a').map((o) => o.id)).toEqual(['b']);
    expect(garderOraclesExistants(l, new Set(['o2'])).map((o) => o.id)).toEqual(['b']);
  });
  it('nettoie les données absurdes', () => {
    expect(nettoyerOraclesPoses('x')).toEqual([]);
    const r = nettoyerOraclesPoses([{ id: 'a', type: 'oracle', oracleId: 'o', x: 'z', y: 3, w: 99999, z: 1 }, { id: 'a', type: 'oracle', oracleId: 'o' }, { id: 'b', type: 'carte' }, null]);
    expect(r).toHaveLength(1); expect(r[0].x).toBe(0); expect(r[0].w).toBe(ORACLE_W_MAX);
  });
});
