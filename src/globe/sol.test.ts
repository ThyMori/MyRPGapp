import { describe, expect, it } from 'vitest'; // outils de test
import { COULEURS_SOL, adoucir, bruit, classesTuile, styliser, styliserAvecEau } from './sol'; // code testé
import { CLASSES } from './terrainHexa'; // types de sol
import { epoqueDe } from './epoque'; // époque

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
    expect(cls[5 * 256 + 101]).toBe(CLASSES.length + 1); // petite route
  });
  it('le texte noir est effacé par les voisins', () => {
    const cls = classesTuile(tuile([170, 211, 223], { c: [0, 0, 0], x0: 50, x1: 52 })); // eau avec un trait noir
    expect(CLASSES[cls[10 * 256 + 50]]).toBe('eau');
  });
  it('la couleur de sortie reste celle du sol, avec une texture', () => {
    const s = styliser(tuile([173, 209, 158])); // forêt
    const vert = COULEURS_SOL[CLASSES.indexOf('foret')]; // couleur de base
    const rouges = new Set<number>(); // valeurs différentes du rouge
    for (let i = 0; i < s.length; i += 4 * 97) { rouges.add(Math.round(s[i])); expect(s[i + 1]).toBeGreaterThan(s[i]); } // plus de vert que de rouge
    expect(rouges.size).toBeGreaterThan(5); // la texture varie
    expect(Math.abs(s[1] - vert[1])).toBeLessThan(vert[1]); // reste dans la gamme
    expect(s[3]).toBe(255);
  });
  it('les textures se raccordent d\'une tuile à l\'autre', () => {
    const a = styliser(tuile([173, 209, 158]), 13, 5, 5); // une tuile
    const b = styliser(tuile([173, 209, 158]), 13, 6, 5); // la voisine de droite
    const c = styliser(tuile([173, 209, 158]), 13, 5, 5); // la première à nouveau
    expect(Array.from(a.slice(0, 64))).toEqual(Array.from(c.slice(0, 64))); // stable
    expect(Array.from(a.slice(0, 64))).not.toEqual(Array.from(b.slice(0, 64))); // pas la même
  });
  it('le bruit est stable et entre 0 et 1', () => {
    expect(bruit(3.3, 4.4, 1)).toBe(bruit(3.3, 4.4, 1));
    const v = bruit(12.7, 8.1, 2);
    expect(v).toBeGreaterThanOrEqual(0);
    expect(v).toBeLessThanOrEqual(1);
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
  it('à l\'époque des cavernes : plus de route, de champs ni de bâti', () => {
    const ancien = epoqueDe({ annee: -8000, mois: 6, jour: 21, heure: 12, minute: 0 }, 45); // préhistoire
    const cls = classesTuile(tuile([238, 240, 213], { c: [255, 255, 255], x0: 100, x1: 103 }), 13, 4079, 2952, ancien); // champs avec une route
    const naturels = new Set([CLASSES.indexOf('foret'), CLASSES.indexOf('prairie')]); // sols de remplacement
    for (let i = 0; i < cls.length; i += 331) expect(naturels.has(cls[i])).toBe(true); // tout est devenu forêt ou prairie
    const bati = classesTuile(tuile([224, 223, 223]), 13, 4079, 2952, ancien); // zone bâtie
    for (let i = 0; i < bati.length; i += 331) expect(bati[i]).not.toBe(CLASSES.indexOf('urbain'));
  });
  it('en 1900 : routes importantes oui, bâti en partie', () => {
    const e = epoqueDe({ annee: 1900, mois: 6, jour: 21, heure: 12, minute: 0 }, 45);
    const bati = classesTuile(tuile([224, 223, 223]), 13, 4079, 2952, e);
    const urbain = CLASSES.indexOf('urbain');
    let n = 0; for (let i = 0; i < bati.length; i++) if (bati[i] === urbain) n++;
    expect(n).toBeGreaterThan(bati.length * 0.2); // une partie reste
    expect(n).toBeLessThan(bati.length * 0.8); // une partie a disparu
  });
  it('les plaques sont les mêmes pour le sol (niveau 14) et les objets (niveau 13)', () => {
    const e = epoqueDe({ annee: 1000, mois: 6, jour: 21, heure: 12, minute: 0 }, 45);
    const a = classesTuile(tuile([238, 240, 213]), 13, 4000, 2900, e); // une tuile du niveau 13
    const b = classesTuile(tuile([238, 240, 213]), 14, 8000, 5800, e); // sa moitié nord-ouest au niveau 14 (4000 × 2 = 8000)
    const champs = CLASSES.indexOf('champs');
    const part = (c: Int8Array) => { let n = 0; for (let i = 0; i < c.length; i++) if (c[i] === champs) n++; return n / c.length; };
    expect(Math.abs(part(a) - part(b))).toBeLessThan(0.3); // même ordre de grandeur de champs restants
  });
  it('le masque de l\'eau est plein dans l\'eau, vide ailleurs, et en dégradé sur la rive', () => {
    const { eau } = styliserAvecEau(tuile([173, 209, 158], { c: [170, 211, 223], x0: 100, x1: 200 })); // forêt avec une bande d'eau
    expect(eau[(10 * 256 + 150) * 4]).toBeGreaterThan(250); // en pleine eau
    expect(eau[(10 * 256 + 20) * 4]).toBeLessThan(5); // en forêt
    const rive = eau[(10 * 256 + 100) * 4]; // au bord
    expect(rive).toBeGreaterThan(20);
    expect(rive).toBeLessThan(235);
  });
});
