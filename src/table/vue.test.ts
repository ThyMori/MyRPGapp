// Tests de la géométrie de la vue (déplacement, zoom, pincement, grille).
import { describe, expect, it } from 'vitest'; // outils de test
import { ZOOM_MAX, ZOOM_MIN, borner, deplacer, facteurMolette, pasDeGrille, pincer, versCanevas, vueDepart, zoomerAutour } from './vue'; // fonctions testées

describe('vue', () => {
  it('borne le zoom et remet une vue absurde à zéro', () => {
    expect(borner({ tx: 0, ty: 0, zoom: 99 }).zoom).toBe(ZOOM_MAX); // trop grand
    expect(borner({ tx: 0, ty: 0, zoom: 0.001 }).zoom).toBe(ZOOM_MIN); // trop petit
    expect(borner({ tx: NaN, ty: 0, zoom: 1 })).toEqual(vueDepart()); // illisible
  });
  it('déplace la vue du glissement', () => {
    expect(deplacer(vueDepart(), 30, -10)).toEqual({ tx: 30, ty: -10, zoom: 1 }); // décalage simple
  });
  it('garde le point sous le curseur quand on zoome', () => {
    const v = { tx: 40, ty: 20, zoom: 1 }; // vue de départ décalée
    const avant = versCanevas(v, 300, 200); // point sous le curseur
    const apres = versCanevas(zoomerAutour(v, 2, 300, 200), 300, 200); // même point après zoom
    expect(apres.x).toBeCloseTo(avant.x); // x inchangé
    expect(apres.y).toBeCloseTo(avant.y); // y inchangé
  });
  it("monter puis descendre la molette revient au même", () => {
    expect(facteurMolette(100, 0, false) * facteurMolette(-100, 0, false)).toBeCloseTo(1); // exponentiel
  });
  it('pince : écarter les doigts agrandit', () => {
    const v = pincer(vueDepart(), { x: 100, y: 100 }, { x: 200, y: 100 }, { x: 50, y: 100 }, { x: 250, y: 100 }); // écartement ×2
    expect(v.zoom).toBeCloseTo(2); // zoom doublé
    const c = versCanevas(v, 150, 100); // le milieu reste le milieu
    expect(c.x).toBeCloseTo(150); // inchangé
  });
  it('élargit le pas de la grille quand elle serait trop serrée', () => {
    expect(pasDeGrille(1)).toBe(40); // pas normal
    expect(pasDeGrille(0.1)).toBe(20); // 4 px → 20 px (×5)
    expect(pasDeGrille(NaN)).toBe(40); // valeur absurde
  });
});
