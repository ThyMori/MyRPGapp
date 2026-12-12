import { describe, expect, it } from 'vitest'; // outils de test
import { TAILLE, altitudeA, decoderAltitude, fenetreRelief, poserTuileRelief } from './relief'; // code testé
import { colonne } from './tuiles'; // position d'une tuile

describe('relief', () => {
  it('décode les altitudes Terrarium', () => {
    expect(decoderAltitude(128, 0, 0)).toBe(0); // niveau de la mer
    expect(decoderAltitude(128, 100, 0)).toBe(100); // 100 m
    expect(decoderAltitude(127, 255, 0)).toBe(-1); // un mètre sous la mer
  });
  it('interpole entre pixels et vaut 0 hors des données', () => {
    const g = fenetreRelief(-0.65, 44.76, 12, 1); // une tuile
    expect(altitudeA(g, -0.65, 44.76)).toBe(0); // pas encore de données
    const px = new Uint8ClampedArray(TAILLE * TAILLE * 4); // une tuile à 100 m partout
    for (let i = 0; i < px.length; i += 4) { px[i] = 128; px[i + 1] = 100; px[i + 3] = 255; }
    poserTuileRelief(g, g.x0, g.y0, px);
    expect(altitudeA(g, -0.65, 44.76)).toBeCloseTo(100, 3);
    expect(altitudeA(g, 40, 10)).toBe(0); // loin de la fenêtre
  });
  it('la fenêtre contient le point', () => {
    const g = fenetreRelief(-0.65, 44.76, 12, 3);
    const c = colonne(-0.65, 12);
    expect(c).toBeGreaterThanOrEqual(g.x0);
    expect(c).toBeLessThan(g.x0 + g.n);
  });
});
