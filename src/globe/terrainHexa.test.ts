import { describe, expect, it } from 'vitest'; // outils de test
import { CLASSES, classer, pointTuile } from './terrainHexa'; // code testé

describe('terrainHexa', () => {
  it('reconnaît les couleurs de la carte OpenStreetMap', () => {
    expect(CLASSES[classer(170, 211, 223)]).toBe('eau');
    expect(CLASSES[classer(173, 209, 158)]).toBe('foret');
    expect(CLASSES[classer(174, 223, 163)]).toBe('vigne');
    expect(CLASSES[classer(238, 240, 213)]).toBe('champs');
    expect(CLASSES[classer(217, 208, 201)]).toBe('urbain');
  });
  it('ignore les routes, le texte et les contours', () => {
    expect(classer(255, 255, 255)).toBe(-1); // route blanche
    expect(classer(0, 0, 0)).toBe(-1); // texte
    expect(classer(232, 146, 162)).toBe(-1); // autoroute
  });
  it('la position d\'une tuile est correcte', () => {
    const p = pointTuile(1, 0, 0, 0, 0); // coin nord-ouest du monde au niveau 1
    expect(p.lon).toBeCloseTo(-180);
    expect(p.lat).toBeCloseTo(85.05, 1);
    expect(pointTuile(0, 0, 0, 128, 128).lon).toBeCloseTo(0);
  });
});
