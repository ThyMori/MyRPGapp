// Tests des matières 3D.
import { describe, expect, it } from 'vitest'; // outils de test
import { MATIERES } from '../table/des'; // matières du menu
import { PARAMS_MATIERE, depuisHsl, tonCreux, tonVeine, versHsl } from './matieres'; // fonctions testées

describe('matières 3D', () => {
  it('toutes les matières du menu ont des réglages valables', () => {
    for (const m of MATIERES) { const p = PARAMS_MATIERE[m.id]; expect(p, m.id).toBeDefined(); for (const v of [p.rugosite, p.metal, p.opacite, p.vernis]) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); } }
  });
  it('convertit RVB ↔ teinte sans perte', () => {
    for (const c of [[0.8, 0.2, 0.1], [0.1, 0.5, 0.9], [0.3, 0.3, 0.3]] as [number, number, number][]) {
      const [h, s, l] = versHsl(c), r = depuisHsl(h, s, l);
      r.forEach((x, i) => expect(x).toBeCloseTo(c[i], 6));
    }
  });
  it('le second ton est différent et le creux plus sombre, toujours entre 0 et 1', () => {
    for (const c of [[0.1, 0.1, 0.12], [0.9, 0.88, 0.8], [0.8, 0.1, 0.1]] as [number, number, number][]) {
      const v = tonVeine(c), k = tonCreux(c);
      expect(v.every((x) => x >= -1e-9 && x <= 1 + 1e-9)).toBe(true); expect(v).not.toEqual(c);
      expect(versHsl(k)[2]).toBeLessThan(versHsl(c)[2] + 1e-9);
    }
  });
});
