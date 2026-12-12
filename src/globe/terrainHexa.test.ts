import { describe, expect, it } from 'vitest'; // outils de test
import { CLASSES, ajouterTuile, classer, coder, decoder, pointTuile, resumer, type Comptes } from './terrainHexa'; // code testé

// Fabrique une tuile 256 × 256 d'une seule couleur.
function tuileUnie(r: number, g: number, b: number): Uint8ClampedArray {
  const p = new Uint8ClampedArray(256 * 256 * 4); // pixels
  for (let i = 0; i < p.length; i += 4) { p[i] = r; p[i + 1] = g; p[i + 2] = b; p[i + 3] = 255; } // remplit
  return p;
}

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
  it('une tuile de forêt donne des cases de forêt', () => {
    const comptes: Comptes = new Map(); // compteurs
    const touchees = ajouterTuile(comptes, tuileUnie(173, 209, 158), 13, 4079, 2952); // tuile près de Bordeaux
    expect(touchees.length).toBeGreaterThan(5); // plusieurs cases
    const r = resumer(comptes.get(`${touchees[0].ligne},${touchees[0].colonne}`)!); // résumé d'une case
    expect(r?.principal).toBe('foret');
    expect(r?.partPrincipal).toBeCloseTo(1, 1);
    expect(r?.secondaire).toBeNull();
  });
  it('résumé de deux sols : dominant et secondaire', () => {
    const tab = new Array(CLASSES.length).fill(0); // compteurs
    tab[CLASSES.indexOf('champs')] = 60;
    tab[CLASSES.indexOf('foret')] = 30;
    tab[CLASSES.indexOf('eau')] = 3;
    const r = resumer(tab);
    expect(r?.principal).toBe('champs');
    expect(r?.secondaire).toBe('foret');
  });
  it('trop peu de pixels : pas de résumé ; rien de marqué : terre', () => {
    expect(resumer(new Array(CLASSES.length).fill(0))).toBeNull();
    const tab = new Array(CLASSES.length).fill(0);
    tab[CLASSES.indexOf('terre')] = 100;
    expect(resumer(tab)?.principal).toBe('terre');
  });
  it('code et décode un résumé', () => {
    const r = { principal: 'foret' as const, partPrincipal: 0.6, secondaire: 'eau' as const, partSecondaire: 0.25 };
    expect(decoder(coder(r))).toEqual(r);
    expect(decoder('n:importe')).toBeNull();
  });
});
