import { describe, expect, it } from 'vitest'; // outils de test
import { RAYON_RADIAL, aBouge, centreRadial, indiceVise, positionsRadial } from './radial'; // fonctions testées

describe('menu radial', () => {
  it('place le premier bouton en haut', () => {
    const p = positionsRadial(4); // quatre boutons
    expect(p[0].x).toBeCloseTo(0); // au-dessus du centre
    expect(p[0].y).toBeCloseTo(-RAYON_RADIAL); // en haut
    expect(p[1].x).toBeCloseTo(RAYON_RADIAL); // le deuxième à droite
  });
  it('vise le bon bouton, aucun près du centre', () => {
    expect(indiceVise(0, -80, 4)).toBe(0); // en haut
    expect(indiceVise(80, 0, 4)).toBe(1); // à droite
    expect(indiceVise(0, 80, 4)).toBe(2); // en bas
    expect(indiceVise(3, 3, 4)).toBeNull(); // zone morte
    expect(indiceVise(0, -80, 0)).toBeNull(); // pas de bouton
  });
  it('ramène le centre dans la surface', () => {
    const c = centreRadial(0, 0, 800, 600); // coin
    expect(c.x).toBeGreaterThan(80); // décalé vers l'intérieur
    expect(c.y).toBeGreaterThan(80); // décalé vers l'intérieur
    expect(centreRadial(5, 5, 100, 100)).toEqual({ x: 50, y: 50 }); // surface minuscule : au milieu
  });
  it("distingue un appui long d'un glisser", () => {
    expect(aBouge(2, 2)).toBe(false); // tremblement du doigt
    expect(aBouge(10, 10)).toBe(true); // vrai mouvement
  });
});
