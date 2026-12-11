// Points d'échantillonnage d'une case (pour lire les sols) : le centre et six points vers les sommets. Fonctions pures.
import { versMetres, type LatLon } from './geo'; // géographie
import { centreDe, contourDe, type Cell } from '../monde/grille'; // grille mondiale

// Points en mètres autour de l'origine : x vers l'est, y vers le sud.
export function echantillonsDeCase(c: Cell, origine: LatLon): { x: number; y: number }[] {
  const ctr = centreDe(c); // centre
  const pts = [versMetres(origine, ctr)]; // le centre d'abord
  for (const v of contourDe(c)) pts.push(versMetres(origine, { lat: ctr.lat + 0.6 * (v.lat - ctr.lat), lon: ctr.lon + 0.6 * (v.lon - ctr.lon) })); // 60 % du chemin vers chaque sommet
  return pts;
}
