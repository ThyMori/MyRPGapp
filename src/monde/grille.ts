// Grille mondiale d'hexagones H3 (bibliothèque h3-js) : une case = un identifiant texte stable. Fonctions pures, sans DOM ni réseau.
// Résolution de voyage : 8 (arête ≈ 531 m, centre à centre ≈ 0,9 km). Zoom local : 9. Village : 10 et 11.
import { areNeighborCells, cellToBoundary, cellToChildren, cellToLatLng, cellToParent, getResolution, gridDisk, gridDistance, isValidCell, latLngToCell } from 'h3-js'; // H3
import type { LatLon } from '../carte/geo'; // coordonnées

export type Cell = string; // identifiant H3 (par ex. « 88184dd443fffff »)

export const RES_VOYAGE = 8; // résolution des cases de voyage
export const RES_MORCEAU = 6; // résolution des « morceaux » de lecture des données (≈ 49 cases de voyage)
export const ARETE_M = 531; // arête moyenne d'une case de voyage, en mètres
export const ECART_M = 920; // distance moyenne de centre à centre entre deux cases voisines, en mètres

// Case de voyage qui contient un point réel.
export function cellDe(p: LatLon, res = RES_VOYAGE): Cell {
  return latLngToCell(p.lat, p.lon, res); // case H3
}

// Une chaîne est-elle un identifiant de case valide ?
export function estCase(c: unknown): c is Cell {
  return typeof c === 'string' && /^[0-9a-f]{15}$/.test(c) && isValidCell(c); // forme et validité
}

// Centre d'une case.
export function centreDe(c: Cell): LatLon {
  const [lat, lon] = cellToLatLng(c); // latitude, longitude
  return { lat, lon };
}

// Les sommets d'une case (latitude, longitude), dans l'ordre.
export function contourDe(c: Cell): LatLon[] {
  return cellToBoundary(c).map(([lat, lon]) => ({ lat, lon })); // sommets
}

// Cases voisines (six, ou cinq pour un pentagone).
export function voisinsDe(c: Cell): Cell[] {
  return gridDisk(c, 1).filter((x) => x !== c); // le disque de rayon 1 sans le centre
}

// Cases à `rayon` pas ou moins du centre (le centre compris).
export function disqueDe(c: Cell, rayon: number): Cell[] {
  return gridDisk(c, Math.max(0, Math.round(rayon))); // disque
}

// Deux cases sont-elles voisines ?
export function sontVoisines(a: Cell, b: Cell): boolean {
  try { return areNeighborCells(a, b); } catch { return false; } // résolutions différentes ou cases invalides : non
}

// Distance en nombre de cases ; si H3 ne sait pas la calculer (très loin, pentagone), estimation d'après les centres.
export function distanceCases(a: Cell, b: Cell): number {
  try { return gridDistance(a, b); } catch { // repli
    const p = centreDe(a); const q = centreDe(b); // centres
    const dx = (q.lon - p.lon) * 111320 * Math.cos(((p.lat + q.lat) / 2) * Math.PI / 180); // mètres vers l'est
    const dy = (q.lat - p.lat) * 110540; // mètres vers le nord
    return Math.round(Math.hypot(dx, dy) / ECART_M); // nombre de cases
  }
}

// « Morceau » qui contient une case : sa case parente de résolution 6.
export function morceauDe(c: Cell): Cell {
  return cellToParent(c, RES_MORCEAU); // parent
}

// Cases de voyage d'un morceau.
export function casesDuMorceau(m: Cell): Cell[] {
  return cellToChildren(m, RES_VOYAGE); // enfants de résolution 8
}

// Résolution d'une case.
export function resolutionDe(c: Cell): number {
  return getResolution(c); // 0 à 15
}

// Nombre entier tiré de l'identifiant (graine des décors).
export function graineDe(c: Cell): number {
  let h = 2166136261; // FNV-1a
  for (let i = 0; i < c.length; i++) { h ^= c.charCodeAt(i); h = Math.imul(h, 16777619); } // mélange
  return h >>> 0;
}
