// Conversion des anciennes sauvegardes (hexagones locaux de 250 m en coordonnées q, r autour d'une origine) vers les cases H3.
import { versLatLon, type LatLon } from '../carte/geo'; // géographie
import { versPixel } from '../carte/hex'; // ancienne grille
import { cellDe, type Cell } from './grille'; // nouvelle grille

const ANCIEN_RAYON_M = 250; // rayon des anciennes cases

// Ancienne case (q, r) → case H3 qui contient son centre.
export function ancienneVersCase(origine: LatLon, q: number, r: number): Cell {
  const c = versPixel({ q, r }, ANCIEN_RAYON_M); // centre en mètres
  return cellDe(versLatLon(origine, c.x, c.y)); // case H3
}

// Ancienne clé « q,r » → case H3 (null si la clé est abîmée).
export function ancienneCleVersCase(origine: LatLon, k: string): Cell | null {
  const m = /^(-?\d+),(-?\d+)$/.exec(k); // deux entiers
  return m ? ancienneVersCase(origine, Number(m[1]), Number(m[2])) : null;
}
