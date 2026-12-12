// Tests du maillage du globe.
import { describe, expect, it } from 'vitest'; // outils de test
import { construireMaillage, pointEcran, rhoMax } from './maillage'; // code testé

describe('maillage du globe', () => {
  it("couvre tout l'hémisphère quand l'écran voit le globe entier", () => {
    expect(rhoMax(100, 500)).toBeCloseTo(Math.PI / 2); // l'écran est plus grand que le globe
    expect(rhoMax(10000, 100)).toBeLessThan(0.02); // de très près : petit angle
  });
  it('place le centre au milieu de l\'écran et garde tout dans le rayon', () => {
    const m = construireMaillage(2, 46, 500, Math.PI / 2); // globe entier de 500 px de rayon
    expect(m.positions[0]).toBeCloseTo(0); // premier point : le centre
    expect(m.positions[1]).toBeCloseTo(0);
    for (let k = 0; k < m.positions.length; k += 3) expect(Math.hypot(m.positions[k], m.positions[k + 1])).toBeLessThanOrEqual(500.01); // dans le disque
  });
  it('donne des directions unitaires', () => {
    const m = construireMaillage(-0.63, 44.77, 300, 1); // Canéjan
    for (let k = 0; k < m.directions.length; k += 3) expect(Math.hypot(m.directions[k], m.directions[k + 1], m.directions[k + 2])).toBeCloseTo(1, 4); // vecteur unité
    expect(m.indices.length).toBe(40 * 96 * 6); // deux triangles par case
  });
  it('le point au centre de la grille est le centre de la vue', () => {
    const m = construireMaillage(10, 20, 300, 1); // vue centrée sur 10°E, 20°N
    const lat = Math.asin(m.directions[1]) / (Math.PI / 180); // latitude du premier point
    const lon = Math.atan2(-m.directions[2], m.directions[0]) / (Math.PI / 180); // longitude du premier point
    expect(lat).toBeCloseTo(20, 3);
    expect(lon).toBeCloseTo(10, 3);
  });
  it("projette un point : le centre au milieu, le nord en haut, la face cachée absente", () => {
    expect(pointEcran(10, 20, 10, 20, 300)).toEqual({ x: 0, y: 0 }); // le centre
    const nord = pointEcran(10, 30, 10, 20, 300)!; // plus au nord
    expect(nord.y).toBeGreaterThan(0); // en haut
    expect(Math.abs(nord.x)).toBeLessThan(1e-9); // même méridien : pas de décalage horizontal
    expect(pointEcran(10 + 170, 20, 10, 20, 300)).toBeNull(); // de l'autre côté du globe
    expect(pointEcran(30, 20, 10, 20, 300)!.x).toBeGreaterThan(0); // à l'est : à droite
  });
});
