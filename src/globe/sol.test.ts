import { describe, expect, it } from 'vitest'; // outils de test
import { COULEURS_SOL, adoucir, classesTuile, styliser } from './sol'; // code testé
import { CLASSES } from './terrainHexa'; // types de sol

// Tuile d'une couleur, avec une bande d'une autre couleur.
function tuile(fond: number[], bande?: { c: number[]; x0: number; x1: number }): Uint8ClampedArray {
  const p = new Uint8ClampedArray(256 * 256 * 4); // pixels
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const c = bande && x >= bande.x0 && x < bande.x1 ? bande.c : fond; // couleur du pixel
    const i = (y * 256 + x) * 4;
    p[i] = c[0]; p[i + 1] = c[1]; p[i + 2] = c[2]; p[i + 3] = 255;
  }
  return p;
}

describe('sol redessiné', () => {
  it('une forêt reste une forêt, une route blanche reste une route', () => {
    const cls = classesTuile(tuile([173, 209, 158], { c: [255, 255, 255], x0: 100, x1: 103 })); // forêt avec une route
    expect(CLASSES[cls[5 * 256 + 10]]).toBe('foret');
    expect(cls[5 * 256 + 101]).toBe(CLASSES.length); // route
  });
  it('le texte noir est effacé par les voisins', () => {
    const cls = classesTuile(tuile([170, 211, 223], { c: [0, 0, 0], x0: 50, x1: 52 })); // eau avec un trait noir
    expect(CLASSES[cls[10 * 256 + 50]]).toBe('eau');
  });
  it('la couleur de sortie est celle du sol', () => {
    const s = styliser(tuile([173, 209, 158])); // forêt
    expect([s[0], s[1], s[2]]).toEqual(COULEURS_SOL[CLASSES.indexOf('foret')]);
    expect(s[3]).toBe(255);
  });
  it('l\'adoucissement fond les bords sans changer une zone unie', () => {
    const p = new Uint8ClampedArray(256 * 256 * 4).fill(255); // blanc
    for (let y = 0; y < 256; y++) for (let x = 0; x < 128; x++) { const i = (y * 256 + x) * 4; p[i] = 0; p[i + 1] = 0; p[i + 2] = 0; } // moitié gauche noire
    const a = adoucir(p);
    expect(a[(10 * 256 + 10) * 4]).toBe(0); // loin du bord : inchangé
    expect(a[(10 * 256 + 127) * 4]).toBeGreaterThan(0); // au bord : fondu
    expect(a[(10 * 256 + 127) * 4]).toBeLessThan(255);
  });
  it('une tuile sans rien de reconnu devient de la terre', () => {
    const cls = classesTuile(tuile([0, 0, 0]));
    expect(CLASSES[cls[0]]).toBe('terre');
  });
});
