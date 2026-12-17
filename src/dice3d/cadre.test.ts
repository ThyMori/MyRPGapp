// Tests du cadre des jets et de la netteté.
import { describe, expect, it } from 'vitest'; // outils de test
import { cadreRepos, cadreRoule, pixelsParUnite } from './cadre'; // fonctions testées

describe('cadre', () => {
  it('contient tous les dés avec une marge', () => {
    const poses = [{ dx: -50, dy: 0, rot: 0 }, { dx: 50, dy: 20, rot: 0 }];
    const c = cadreRepos(poses, 40);
    expect(c.x).toBeLessThan(-50 - 20); expect(c.x + c.w).toBeGreaterThan(50 + 20); expect(c.y).toBeLessThan(0); expect(c.y + c.h).toBeGreaterThan(20);
  });
  it('le cadre du roulé englobe le cadre posé', () => {
    const r = cadreRepos([{ dx: 0, dy: 0, rot: 0 }], 40), g = cadreRoule(r, 40);
    expect(g.x).toBeLessThan(r.x); expect(g.x + g.w).toBeGreaterThan(r.x + r.w); expect(g.y).toBeLessThan(r.y); expect(g.y + g.h).toBeGreaterThan(r.y + r.h);
  });
  it('borne la netteté pour les grandes images', () => {
    expect(pixelsParUnite(1, 2, { x: 0, y: 0, w: 100, h: 100 })).toBe(2);
    expect(pixelsParUnite(10, 3, { x: 0, y: 0, w: 1000, h: 500 })).toBeCloseTo(1.4, 5);
    expect(pixelsParUnite(NaN, NaN, { x: 0, y: 0, w: 10, h: 10 })).toBe(2);
  });
});
