// Tests des fiches posées sur la table.
import { describe, expect, it } from 'vitest';
import { FICHE_H, FICHE_L, deplacerFiche, garderExistantes, hauteurFiche, nettoyerFiches, pincerFiche, poserFiche, redimensionnerFiche, retirerFiche } from './fiches';

describe('fiches posées', () => {
  it('garde le rapport de la feuille', () => expect(hauteurFiche({ w: FICHE_L })).toBeCloseTo(FICHE_H));
  it('pose au centre, devant tout', () => {
    const l = poserFiche([], 'a', 'p1', { x: 500, y: 300 }, 1000, 7);
    expect(l).toHaveLength(1);
    expect(l[0].z).toBe(8);
    expect(l[0].x + l[0].w / 2).toBeCloseTo(500);
    expect(l[0].y + hauteurFiche(l[0]) / 2).toBeCloseTo(300);
  });
  it('déplace, redimensionne et pince sans sortir des bornes', () => {
    const o = poserFiche([], 'a', 'p1', { x: 0, y: 0 }, 1000, 0)[0];
    expect(deplacerFiche(o, 10, -5).x).toBeCloseTo(o.x + 10);
    expect(redimensionnerFiche(o, 100, 100).w).toBeGreaterThan(o.w);
    expect(redimensionnerFiche(o, -1e9, -1e9).w).toBeGreaterThanOrEqual(300);
    const p = pincerFiche(o, 2);
    expect(p.x + p.w / 2).toBeCloseTo(o.x + o.w / 2);
  });
  it('retire et garde les existantes', () => {
    const l = poserFiche(poserFiche([], 'a', 'p1', { x: 0, y: 0 }, 1000, 0), 'b', 'p2', { x: 0, y: 0 }, 1000, 1);
    expect(retirerFiche(l, 'a').map((o) => o.id)).toEqual(['b']);
    expect(garderExistantes(l, new Set(['p2'])).map((o) => o.id)).toEqual(['b']);
  });
  it('nettoie le stockage', () => {
    expect(nettoyerFiches('x')).toEqual([]);
    const n = nettoyerFiches([{ id: 'a', type: 'fiche', jeu: 'anneau', persoId: 'p', x: 'zz', y: 1, w: 5, z: 0 }, { id: 'a', type: 'fiche', jeu: 'anneau', persoId: 'p' }, { id: 'c', type: 'carte' }, null]);
    expect(n).toHaveLength(1);
    expect(n[0].x).toBe(0); expect(n[0].w).toBe(300);
  });
});
