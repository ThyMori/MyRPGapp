// Logique pure des objets posés sur le sol (sans DOM ni réseau) : où placer arbres, maisons, rochers…
// d'après les types de sol d'une tuile OpenStreetMap. Le placement est déterministe (même tuile = mêmes objets).
import { CLASSES } from './terrainHexa'; // types de sol
import { classesTuile } from './sol'; // classes d'une tuile
import { EPOQUE_ACTUELLE, type Epoque } from './epoque'; // ce qui existe selon la date
import { pointTuile } from './terrainHexa'; // position d'un point de tuile

export type Objet = 'arbre' | 'maison' | 'vigne' | 'buisson' | 'rocher' | 'meule' | 'feuillu' | 'palmier' | 'arbreNeige' | 'feuilluNu'; // sortes d'objets
export const OBJETS: Objet[] = ['arbre', 'maison', 'vigne', 'buisson', 'rocher', 'meule', 'feuillu', 'palmier', 'arbreNeige', 'feuilluNu']; // ordre fixe (indice = numéro de l'objet)

export interface Prop {
  lon: number; // position en degrés
  lat: number;
  objet: number; // indice dans OBJETS
  taille: number; // facteur de taille (0,8 à 1,2)
  angle: number; // rotation en radians
}

const CELLULE = 8; // côté d'une cellule en pixels de tuile
const MAX_PAR_TUILE = 450; // plafond d'objets par tuile

// Sol → objet posé dessus, et probabilité qu'une cellule en reçoive un.
const REGLES: Partial<Record<(typeof CLASSES)[number], { objet: Objet; proba: number }>> = {
  foret: { objet: 'arbre', proba: 0.75 },
  vigne: { objet: 'vigne', proba: 0.8 },
  urbain: { objet: 'maison', proba: 0.3 },
  lande: { objet: 'buisson', proba: 0.5 },
  roche: { objet: 'rocher', proba: 0.6 },
  champs: { objet: 'meule', proba: 0.04 },
};

// Nombre pseudo-aléatoire stable entre 0 et 1 pour une cellule et un « grain ».
export function hasard(z: number, x: number, y: number, cx: number, cy: number, grain: number): number {
  let h = (z * 73856093) ^ (x * 19349663) ^ (y * 83492791) ^ (cx * 2654435761) ^ (cy * 40503) ^ (grain * 97531); // mélange d'entiers
  h = Math.imul(h ^ (h >>> 15), 2246822519); // brasse
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296; // entre 0 et 1
}

// Objets d'une tuile (niveau z, colonne x, ligne y) d'après ses pixels RGBA 256 × 256.
export function genererProps(pixels: Uint8ClampedArray, z: number, x: number, y: number, e: Epoque = EPOQUE_ACTUELLE): Prop[] {
  const cls = classesTuile(pixels, z, x, y, e); // type de sol de chaque pixel (selon l'époque)
  const liste: Prop[] = []; // objets
  for (let cy = 0; cy < 256 / CELLULE; cy++) {
    for (let cx = 0; cx < 256 / CELLULE; cx++) {
      const centre = (cy * CELLULE + CELLULE / 2) * 256 + cx * CELLULE + CELLULE / 2; // pixel au centre de la cellule
      const regle = REGLES[CLASSES[cls[centre]]]; // règle du sol
      if (!regle || hasard(z, x, y, cx, cy, 1) > regle.proba) continue; // pas d'objet ici
      const dx = (hasard(z, x, y, cx, cy, 2) - 0.5) * CELLULE * 0.8; // décalage dans la cellule
      const dy = (hasard(z, x, y, cx, cy, 3) - 0.5) * CELLULE * 0.8;
      const p = pointTuile(z, x, y, cx * CELLULE + CELLULE / 2 + dx, cy * CELLULE + CELLULE / 2 + dy); // position réelle
      liste.push({ lon: p.lon, lat: p.lat, objet: OBJETS.indexOf(regle.objet), taille: 0.8 + 0.4 * hasard(z, x, y, cx, cy, 4), angle: hasard(z, x, y, cx, cy, 5) * Math.PI * 2 });
      if (liste.length >= MAX_PAR_TUILE) return liste; // plafond atteint
    }
  }
  return liste;
}
