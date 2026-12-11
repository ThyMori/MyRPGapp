// Tests des tirages déterministes de décor.
import { describe, expect, it } from 'vitest'; // outils de test
import { alea, graine, semis } from './semis'; // module testé

describe('semis', () => {
  it('la graine et le générateur sont déterministes', () => {
    expect(graine(3, -4)).toBe(graine(3, -4)); // même case, même graine
    expect(graine(3, -4)).not.toBe(graine(-4, 3)); // cases différentes, graines différentes
    const a = alea(42); const b = alea(42); // deux générateurs identiques
    expect([a(), a(), a()]).toEqual([b(), b(), b()]); // même suite
  });
  it('les points restent dans la case, espacés, et le tirage est stable', () => {
    const p = semis(graine(5, 2), 8, 0.3); // huit points
    expect(p.length).toBeGreaterThan(3); // on en obtient plusieurs
    expect(p).toEqual(semis(graine(5, 2), 8, 0.3)); // stable
    for (const a of p) expect(Math.abs(a.x)).toBeLessThanOrEqual(0.82); // dans la largeur
    for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) expect(Math.hypot(p[i].x - p[j].x, p[i].y - p[j].y)).toBeGreaterThanOrEqual(0.3 - 1e-9); // écart minimal
  });
});
