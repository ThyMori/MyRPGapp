import { describe, expect, it } from 'vitest'; // outils de test
import { OBJETS, genererProps, hasard } from './props'; // code testé

// Tuile 256 × 256 d'une seule couleur.
function tuile(c: number[]): Uint8ClampedArray {
  const p = new Uint8ClampedArray(256 * 256 * 4);
  for (let i = 0; i < p.length; i += 4) { p[i] = c[0]; p[i + 1] = c[1]; p[i + 2] = c[2]; p[i + 3] = 255; }
  return p;
}

describe('props', () => {
  it('le hasard est stable et entre 0 et 1', () => {
    expect(hasard(13, 4079, 2952, 3, 4, 1)).toBe(hasard(13, 4079, 2952, 3, 4, 1));
    const v = hasard(13, 1, 2, 3, 4, 5);
    expect(v).toBeGreaterThanOrEqual(0);
    expect(v).toBeLessThan(1);
  });
  it('une forêt donne des arbres', () => {
    const p = genererProps(tuile([173, 209, 158]), 13, 4079, 2952);
    expect(p.length).toBeGreaterThan(300); // beaucoup d'arbres
    expect(p.length).toBeLessThanOrEqual(450); // plafond
    expect(new Set(p.map((o) => OBJETS[o.objet]))).toEqual(new Set(['arbre']));
  });
  it('une zone bâtie donne des maisons', () => {
    const p = genererProps(tuile([224, 223, 223]), 13, 4079, 2952);
    expect(p.length).toBeGreaterThan(100);
    expect(OBJETS[p[0].objet]).toBe('maison');
  });
  it('l\'eau ne donne rien, et le résultat est stable', () => {
    expect(genererProps(tuile([170, 211, 223]), 13, 1, 1)).toHaveLength(0);
    const a = genererProps(tuile([173, 209, 158]), 13, 5, 6);
    const b = genererProps(tuile([173, 209, 158]), 13, 5, 6);
    expect(a).toEqual(b);
  });
  it('les objets restent dans la tuile', () => {
    const p = genererProps(tuile([173, 209, 158]), 13, 4079, 2952);
    const lonMin = (4079 / 8192) * 360 - 180; // bord ouest
    const lonMax = (4080 / 8192) * 360 - 180; // bord est
    for (const o of p) { expect(o.lon).toBeGreaterThanOrEqual(lonMin); expect(o.lon).toBeLessThanOrEqual(lonMax); }
  });
});
