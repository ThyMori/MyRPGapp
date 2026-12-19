// Tests du passage objets de la table ↔ boîtes.
import { describe, expect, it } from 'vitest';
import { ecrireBoites, lireBoites, type ObjetsSelectionnables } from './boitesTable';
import { poserFiche } from './fiches';
import { poserFeuille, dimensions } from './feuilles';
import { poserJeton } from './jetons';
import { poserVoyage } from './voyages';

function table(): ObjetsSelectionnables {
  return {
    objets: [], fiches: poserFiche([], 'f1', 'p1', { x: 500, y: 500 }, 1000, 0),
    voyages: poserVoyage([], 'v1', 'vv', { x: 0, y: 0 }, 1000, 5), feuilles: poserFeuille([], 'fe1', { x: 100, y: 100 }, 2, 1),
    jetons: poserJeton([], 'j1', 'p1', { x: 50, y: 50 }, 40, 3),
  };
}

describe('boîtes de la table', () => {
  it('lit toutes les boîtes, du fond au devant', () => {
    const l = lireBoites(table());
    expect(l.map((b) => b.id)).toEqual(['f1', 'fe1', 'j1', 'v1']); // z 1, 3, 4, 6
    expect(l.find((b) => b.id === 'j1')).toMatchObject({ genre: 'jeton', w: 40, h: 40 });
    expect(l.find((b) => b.id === 'fe1')).toMatchObject({ w: dimensions(0, 1).w, h: dimensions(0, 1).h });
  });
  it('relire ce qu\'on vient d\'écrire redonne les mêmes boîtes', () => {
    const t = table(); const l = lireBoites(t);
    expect(lireBoites({ ...t, ...ecrireBoites(t, l) })).toEqual(l);
  });
  it('écrit la place et la taille, bornées', () => {
    const t = table(); const l = lireBoites(t).map((b) => (b.id === 'f1' ? { ...b, x: 10, y: 20, w: 400 } : b.id === 'j1' ? { ...b, w: 1 } : b.id === 'fe1' ? { ...b, w: dimensions(0, 2).w } : b));
    const e = ecrireBoites(t, l);
    expect(e.fiches[0]).toMatchObject({ x: 10, y: 20, w: 400 });
    expect(e.jetons[0].w).toBe(8); // diamètre minimal
    expect(e.feuilles[0].echelle).toBeCloseTo(2);
  });
  it('feuille tournée : l\'échelle suit la page vue', () => {
    const t = table(); t.feuilles = [{ ...t.feuilles[0], rot: 1 }]; const l = lireBoites(t); const b = l.find((x) => x.id === 'fe1');
    expect(ecrireBoites(t, l.map((x) => (x.id === 'fe1' && b ? { ...x, w: b.w * 0.5 } : x))).feuilles[0].echelle).toBeCloseTo(0.5);
  });
});
