// Logique pure des tuiles satellite (sans DOM ni réseau) : niveau de détail, fenêtre de tuiles, adresses.

export const TAILLE_TUILE = 256; // pixels d'une tuile
export const NIVEAU_MAX = 8; // la photo satellite s'arrête à ce niveau (environ 500 m par pixel)
export const NIVEAU_MIN = 2; // en dessous, la photo du globe entier suffit
export const FENETRE = 5; // la fenêtre fait FENETRE × FENETRE tuiles
const RAYON_TERRE_M = 6371000; // rayon de la Terre en mètres
const METRES_PAR_PIXEL_NIVEAU_0 = 156543.03; // mètres par pixel au niveau 0 à l'équateur

export interface Fenetre {
  z: number; // niveau
  x0: number; // colonne de la première tuile
  y0: number; // ligne de la première tuile
  n: number; // nombre de tuiles par côté
  lonMin: number; // limites en radians (ouest, est)
  lonMax: number;
  yMin: number; // limites en ordonnée de Mercator (sud, nord)
  yMax: number;
  tuiles: { x: number; y: number }[]; // les tuiles de la fenêtre
}

// Niveau de tuiles dont les pixels ont à peu près la taille des pixels de l'écran (rayon du globe en pixels, latitude en degrés).
export function niveauTuiles(rayonPx: number, latDeg: number): number {
  const mParPixelEcran = RAYON_TERRE_M / rayonPx; // mètres représentés par un pixel de l'écran
  const cosLat = Math.max(0.05, Math.cos((latDeg * Math.PI) / 180)); // Mercator grossit vers les pôles
  const z = Math.round(Math.log2((METRES_PAR_PIXEL_NIVEAU_0 * cosLat) / mParPixelEcran)); // niveau le plus proche
  return Math.min(NIVEAU_MAX, Math.max(NIVEAU_MIN, z)); // dans les limites
}

// Colonne de tuile (fractionnaire) d'une longitude en degrés.
export function colonne(lonDeg: number, z: number): number {
  return ((lonDeg + 180) / 360) * 2 ** z; // 0 à 2^z
}

// Ligne de tuile (fractionnaire) d'une latitude en degrés (Mercator, 0 = nord).
export function ligne(latDeg: number, z: number): number {
  const lat = (Math.max(-85.0511, Math.min(85.0511, latDeg)) * Math.PI) / 180; // limite de Mercator
  return ((1 - Math.log(Math.tan(Math.PI / 4 + lat / 2)) / Math.PI) / 2) * 2 ** z; // 0 à 2^z
}

// Ordonnée de Mercator (radians) du bord nord de la ligne y.
function yMercator(y: number, z: number): number {
  return Math.PI * (1 - (2 * y) / 2 ** z); // de +π (nord) à -π (sud)
}

// La fenêtre de tuiles centrée sur un point, bornée aux tuiles qui existent.
export function fenetre(lonDeg: number, latDeg: number, z: number): Fenetre {
  const total = 2 ** z; // tuiles par côté au niveau z
  const n = Math.min(FENETRE, total); // pas plus que le monde
  const cx = Math.floor(colonne(lonDeg, z)); // colonne du centre
  const cy = Math.floor(ligne(latDeg, z)); // ligne du centre
  const x0 = Math.min(total - n, Math.max(0, cx - Math.floor(n / 2))); // première colonne
  const y0 = Math.min(total - n, Math.max(0, cy - Math.floor(n / 2))); // première ligne
  const tuiles: { x: number; y: number }[] = []; // résultat
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) tuiles.push({ x: x0 + i, y: y0 + j }); // ligne par ligne
  return {
    z, x0, y0, n,
    lonMin: (x0 / total) * 2 * Math.PI - Math.PI, // bord ouest
    lonMax: ((x0 + n) / total) * 2 * Math.PI - Math.PI, // bord est
    yMin: yMercator(y0 + n, z), // bord sud
    yMax: yMercator(y0, z), // bord nord
    tuiles,
  };
}

// Adresse d'une tuile : NASA GIBS, Blue Marble Next Generation (images de la NASA, libres de droits).
export function urlTuile(z: number, x: number, y: number): string {
  return `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_NextGeneration/default/GoogleMapsCompatible_Level${NIVEAU_MAX}/${z}/${y}/${x}.jpeg`; // niveau/ligne/colonne
}
