// Tests des feuilles de brouillon.
import { describe, expect, it } from 'vitest';
import { contourDechire, echelleDepart, echeller, FEUILLE_H, FEUILLE_L, ajouterPoint, cheminTrait, dimensions, gommer, longueur, nettoyerFeuilles, pageDepuisCanevas, poserFeuille, tourner, traitTouche, versPage, type Trait } from './feuilles';
import { nettoyerEtat } from './etat';

const trait = (id: string, pts: number[]): Trait => ({ id, encre: 0, largeur: 2, pts });

describe('feuilles de brouillon', () => {
  it('pose en portrait, centrée, devant les autres', () => {
    const l = poserFeuille([], 'f', { x: 500, y: 500 }, 4);
    expect(l[0]?.rot).toBe(0); expect(l[0]?.z).toBe(5); expect(l[0]?.x).toBe(500 - FEUILLE_L / 2);
  });
  it('tourner échange portrait et paysage autour du centre', () => {
    const f = poserFeuille([], 'f', { x: 0, y: 0 }, 0)[0]!;
    const p = tourner(f, 1);
    expect(p.rot).toBe(1); expect(dimensions(p.rot)).toEqual({ w: FEUILLE_H, h: FEUILLE_L });
    expect(p.x + FEUILLE_H / 2).toBeCloseTo(f.x + FEUILLE_L / 2); expect(p.y + FEUILLE_L / 2).toBeCloseTo(f.y + FEUILLE_H / 2);
    expect(tourner(tourner(tourner(tourner(f, 1), 1), 1), 1).rot).toBe(0); expect(tourner(f, -1).rot).toBe(3);
  });
  it('un point de la page revient au même endroit après un quart de tour', () => {
    // coin haut gauche de la page (0, 0) : une fois tournée à droite, il est en haut à droite du cadre (FEUILLE_H, 0)
    expect(versPage(1, FEUILLE_H, 0)).toEqual({ x: 0, y: 0 }); expect(versPage(2, FEUILLE_L, FEUILLE_H)).toEqual({ x: 0, y: 0 }); expect(versPage(3, 0, FEUILLE_L)).toEqual({ x: 0, y: 0 });
    expect(pageDepuisCanevas({ x: 100, y: 50, rot: 0 }, 130, 90)).toEqual({ x: 30, y: 40 });
  });
  it('les points trop proches sont ignorés, les autres arrondis', () => {
    let p: number[] = []; p = ajouterPoint(p, 0, 0); p = ajouterPoint(p, 0.3, 0.2); p = ajouterPoint(p, 10.04, 0);
    expect(p).toEqual([0, 0, 10, 0]); expect(longueur(p)).toBe(10);
  });
  it('chemin lissé', () => {
    expect(cheminTrait([])).toBe(''); expect(cheminTrait([5, 5])).toContain('M5 5');
    expect(cheminTrait([0, 0, 10, 0, 20, 10])).toBe('M0 0Q10 0 15 5L20 10');
  });
  it('la gomme retire les tracés touchés', () => {
    const t = [trait('a', [0, 0, 100, 0]), trait('b', [0, 200, 100, 200])];
    expect(traitTouche(t[0]!, 50, 5)).toBe(true); expect(traitTouche(t[0]!, 50, 50)).toBe(false);
    expect(gommer(t, 50, 4).map((x) => x.id)).toEqual(['b']); expect(gommer(t, 500, 500)).toBe(t);
  });
  it('nettoyage : types inconnus, doublons, nombres absurdes, plafonds', () => {
    const l = nettoyerFeuilles([
      { id: 'a', type: 'feuille', x: 'x', rot: 7, traits: [{ id: 't', encre: 99, largeur: 1e9, pts: [1, 2, 3] }, { id: 't', pts: [1, 2] }, { id: 'v', pts: [] }, 5], textes: [{ id: 'x', texte: 'salut', taille: 1e9 }, { id: 'y' }] },
      { id: 'a', type: 'feuille' }, { id: 'b', type: 'fiche' }, 4,
    ]);
    expect(l).toHaveLength(1); const f = l[0]!;
    expect(f.x).toBe(0); expect(f.rot).toBe(3); expect(f.traits).toHaveLength(1); expect(f.traits[0]?.pts).toEqual([1, 2]); expect(f.traits[0]?.encre).toBe(3); expect(f.traits[0]?.largeur).toBeLessThanOrEqual(40);
    expect(f.textes).toHaveLength(1); expect(f.textes[0]?.taille).toBe(200);
    expect(nettoyerFeuilles('non')).toEqual([]);
  });
  it("l'état de la table garde les feuilles et accepte un ancien état sans feuilles", () => {
    expect(nettoyerEtat({}).feuilles).toEqual([]);
    expect(nettoyerEtat({ feuilles: [{ id: 'a', type: 'feuille' }] }).feuilles).toHaveLength(1);
  });
  it("l'échelle de départ garde la feuille petite et l'échelle change la taille autour du centre", () => {
    expect(echelleDepart(1000, 700)).toBe(echelleDepart(50, 30000)); expect(echelleDepart(1000, 700) * FEUILLE_L).toBeCloseTo(600); const e = echelleDepart(1000, 700); // ne dépend pas du zoom
    const f = poserFeuille([], 'f', { x: 0, y: 0 }, 0, e)[0]!; expect(f.echelle).toBe(e); expect(f.x + (FEUILLE_L * e) / 2).toBeCloseTo(0);
    const g = echeller(f, 2); expect(g.echelle).toBeCloseTo(e * 2); expect(g.x + (FEUILLE_L * g.echelle) / 2).toBeCloseTo(0); expect(echeller(f, 1e9).echelle).toBe(4);
    expect(dimensions(0, 0.5)).toEqual({ w: FEUILLE_L / 2, h: FEUILLE_H / 2 });
    expect(pageDepuisCanevas({ x: 100, y: 50, rot: 0, echelle: 0.5 }, 130, 90)).toEqual({ x: 60, y: 80 });
  });
  it('le contour déchiré est un chemin valide', () => {
    const c = contourDechire(); expect(c.startsWith('M0 0')).toBe(true); expect(c.endsWith('Z')).toBe(true); expect(c).not.toContain('NaN'); expect(contourDechire()).toBe(c);
  });
});
