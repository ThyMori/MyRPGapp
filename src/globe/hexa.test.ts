import { describe, expect, it } from 'vitest'; // outils de test
import { RAYON_HEXA_KM, centreHexa, hexaDe, hexasVisibles, sommetsHexa } from './hexa'; // code testé

const KM = 111.195; // km par degré de latitude

describe('hexa', () => {
  it('le centre d\'une case retombe dans la même case', () => {
    for (const lat of [0, 44.76, 48.74, 66]) {
      const h = hexaDe(5, lat); // case de départ
      const c = centreHexa(h); // son centre
      expect(hexaDe(c.lon, c.lat)).toEqual(h); // même case
    }
  });
  it('les sommets sont à un rayon du centre', () => {
    const h = hexaDe(-0.65, 44.76); // case près de Canéjan
    const c = centreHexa(h); // centre
    for (const [lo, la] of sommetsHexa(h)) {
      const d = Math.hypot((lo - c.lon) * KM * Math.cos((c.lat * Math.PI) / 180), (la - c.lat) * KM); // distance en km
      expect(d).toBeCloseTo(RAYON_HEXA_KM, 2); // un rayon
    }
  });
  it('deux cases voisines d\'une ligne sont à 1 km', () => {
    const a = centreHexa({ ligne: 10, colonne: 3 }); // une case
    const b = centreHexa({ ligne: 10, colonne: 4 }); // sa voisine
    const d = (b.lon - a.lon) * KM * Math.cos((a.lat * Math.PI) / 180); // distance en km
    expect(d).toBeCloseTo(1, 2); // 1 km de centre à centre
  });
  it('couvre un rectangle avec un nombre de cases plausible', () => {
    const n = hexasVisibles(2, 48, 5, 5).length; // 10 km × 10 km (+ marge)
    expect(n).toBeGreaterThan(115); // au moins la surface (100 km² / 0,87 km² par case)
    expect(n).toBeLessThan(500); // pas absurde
  });
});
