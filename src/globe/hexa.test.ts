import { describe, expect, it } from 'vitest'; // outils de test
import { RAYON_HEXA_KM, centreHexa, hexaDe, hexasVisibles, sommetsHexa, zoneDe, type Hexa } from './hexa'; // code testé

const KM = 111.195; // km par degré de latitude

// Distance en km entre deux points (lon, lat) proches.
function dist(a: { lon: number; lat: number }, b: { lon: number; lat: number }): number {
  const lat = (a.lat + b.lat) / 2; // latitude moyenne
  return Math.hypot((a.lon - b.lon) * KM * Math.cos((lat * Math.PI) / 180), (a.lat - b.lat) * KM); // km
}

describe('hexa', () => {
  it('le centre d\'une case retombe dans la même case', () => {
    for (const [lon, lat] of [[5, 0], [5, 44.76], [-0.65, 48.74], [20, 66], [-122, 37], [179.5, 10]]) {
      const h = hexaDe(lon, lat); // case de départ
      const c = centreHexa(h); // son centre
      expect(hexaDe(c.lon, c.lat)).toEqual(h); // même case
    }
  });
  it('les sommets sont à un rayon du centre', () => {
    const h = hexaDe(-0.65, 44.76); // case près de Canéjan
    const c = centreHexa(h); // centre
    for (const [lo, la] of sommetsHexa(h)) expect(dist({ lon: lo, lat: la }, c)).toBeCloseTo(RAYON_HEXA_KM, 2); // un rayon
  });
  it('les centres de deux cases voisines sont à 1 km', () => {
    const h: Hexa = { zone: zoneDe(-0.65), ligne: 5740, colonne: -95 }; // une case
    const voisines: Hexa[] = [
      { ...h, colonne: h.colonne + 1 }, // à droite
      { ...h, ligne: h.ligne + 1, colonne: h.colonne }, // en haut (ligne paire : décalage de +½)
      { ...h, ligne: h.ligne + 1, colonne: h.colonne - 1 }, // en haut à gauche
      { ...h, ligne: h.ligne - 1, colonne: h.colonne }, // en bas
    ];
    for (const v of voisines) expect(dist(centreHexa(h), centreHexa(v))).toBeCloseTo(1, 1); // 1 km (à 0,05 km près)
  });
  it('les cases voisines partagent exactement leurs sommets (pas de double trait)', () => {
    // Plusieurs endroits, y compris loin du méridien 0 et à haute latitude, là où l'ancienne grille se décalait.
    for (const [lon, lat] of [[-0.65, 44.76], [20.3, 60.1], [-122.4, 37.8], [139.7, 35.7]]) {
      const h = hexaDe(lon, lat); // une case
      const s = sommetsHexa(h); // ses sommets
      const voisines = [
        { ...h, colonne: h.colonne + 1 }, { ...h, colonne: h.colonne - 1 }, // gauche et droite
        { ...h, ligne: h.ligne + 1, colonne: h.colonne + (((h.ligne % 2) + 2) % 2 === 1 ? 1 : 0) }, { ...h, ligne: h.ligne + 1, colonne: h.colonne - (((h.ligne % 2) + 2) % 2 === 1 ? 0 : 1) }, // au-dessus
        { ...h, ligne: h.ligne - 1, colonne: h.colonne + (((h.ligne % 2) + 2) % 2 === 1 ? 1 : 0) }, { ...h, ligne: h.ligne - 1, colonne: h.colonne - (((h.ligne % 2) + 2) % 2 === 1 ? 0 : 1) }, // en dessous
      ];
      for (const v of voisines) {
        const t = sommetsHexa(v); // sommets de la voisine
        let communs = 0; // sommets confondus
        for (const a of s) for (const b of t) if (dist({ lon: a[0], lat: a[1] }, { lon: b[0], lat: b[1] }) < 0.001) communs++; // à moins de 1 m
        expect(communs).toBe(2); // une arête commune : deux sommets exactement partagés
      }
    }
  });
  it('couvre un rectangle avec un nombre de cases plausible', () => {
    const n = hexasVisibles(2, 48, 5, 5).length; // 10 km × 10 km (+ marge)
    expect(n).toBeGreaterThan(115); // au moins la surface (100 km² / 0,87 km² par case)
    expect(n).toBeLessThan(500); // pas absurde
  });
  it('les cases visibles contiennent celle du centre', () => {
    const h = hexaDe(-0.65, 44.76);
    expect(hexasVisibles(-0.65, 44.76, 3, 3).some((x) => x.zone === h.zone && x.ligne === h.ligne && x.colonne === h.colonne)).toBe(true);
  });
});
