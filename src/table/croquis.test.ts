// Tests des traits au crayon : déterministes et bornés.
import { describe, expect, it } from 'vitest';
import { alea, cheminPoints, graineDe, hexagoneMain, traitCrayon } from './croquis';

describe('croquis', () => {
  it('même graine, mêmes nombres', () => { const a = alea(5), b = alea(5); expect([a(), a(), a()]).toEqual([b(), b(), b()]); expect(graineDe('x')).toBe(graineDe('x')); expect(graineDe('x')).not.toBe(graineDe('y')); });
  it('le trait garde ses extrémités à peu près et reste proche du tracé', () => {
    const base = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 50 }];
    const t = traitCrayon(base, 2, 10, 7);
    expect(t.length).toBeGreaterThan(base.length); expect(t[0]).toEqual(base[0]);
    expect(Math.hypot(t[t.length - 1].x - 100, t[t.length - 1].y - 50)).toBeLessThanOrEqual(1);
    for (const p of t.slice(0, 11)) expect(Math.abs(p.y)).toBeLessThanOrEqual(2);
    expect(traitCrayon(base, 2, 10, 7)).toEqual(t);
  });
  it('un trait de moins de deux points est rendu tel quel', () => { expect(traitCrayon([{ x: 1, y: 2 }], 2, 10, 1)).toEqual([{ x: 1, y: 2 }]); expect(traitCrayon([], 2, 10, 1)).toEqual([]); });
  it('un hexagone tremblé a six sommets proches du cercle', () => {
    const h = hexagoneMain(10, 10, 20, 3); expect(h).toHaveLength(6);
    for (const p of h) expect(Math.hypot(p.x - 10, p.y - 10)).toBeGreaterThan(15);
    expect(cheminPoints(h, true).endsWith('Z')).toBe(true);
  });
});
