// Tests du rendu du terrain.
import { describe, expect, it } from 'vitest'; // outils de test
import { bruit, creerMaillage, fbm, plusProche, rendreTerrain, type InfoCase } from './terrain'; // module testé

describe('terrain', () => {
  it('le bruit est stable et dans [0, 1[', () => {
    expect(bruit(3.2, 7.9)).toBe(bruit(3.2, 7.9)); // déterministe
    for (let i = 0; i < 50; i++) { const b = fbm(i * 0.37, i * 1.13); expect(b).toBeGreaterThanOrEqual(0); expect(b).toBeLessThan(1); } // borné
  });
  it('remplit une image opaque, noire pour l\'inconnu', () => {
    const img = { width: 4, height: 4, data: new Uint8ClampedArray(4 * 4 * 4) } as ImageData; // image réduite
    const inconnu: InfoCase = { rvb: [0, 0, 0], alt: null, voile: 0, tex: 'inconnu' }; // case inconnue
    rendreTerrain(img, { cx: 0, cy: 0, echelle: 0.25, w: 16, h: 16, rayon: 531 }, 4, creerMaillage([0], [0], 920), () => inconnu, new Float32Array([NaN])); // rendu
    expect(img.data[3]).toBe(255); // opaque
    expect(img.data[0]).toBe(0); // noir
  });
  it('retrouve la case la plus proche', () => {
    const m = creerMaillage([0, 920, 460], [0, 0, 800], 920); // trois centres
    expect(plusProche(m, 100, 50, 700)).toBe(0); // près du premier
    expect(plusProche(m, 900, 40, 700)).toBe(1); // près du deuxième
    expect(plusProche(m, 5000, 5000, 700)).toBe(-1); // trop loin de tout
  });
  it('une forêt est plus verte que rouge', () => {
    const img = { width: 2, height: 2, data: new Uint8ClampedArray(16) } as ImageData; // image réduite
    const foret: InfoCase = { rvb: [44, 84, 46], alt: null, voile: 0, tex: 'foret' }; // forêt
    rendreTerrain(img, { cx: 0, cy: 0, echelle: 0.25, w: 8, h: 8, rayon: 531 }, 4, creerMaillage([0], [0], 920), () => foret, new Float32Array([NaN])); // rendu
    expect(img.data[1]).toBeGreaterThan(img.data[0]); // plus de vert que de rouge
  });
});
