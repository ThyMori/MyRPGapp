// Logique pure des tuiles satellite (sans DOM ni réseau) : niveau de détail, fenêtre de tuiles, adresses.

export const TAILLE_TUILE = 256; // pixels d'une tuile
export const NIVEAU_MIN = 2; // en dessous, la photo du globe entier suffit
export const FENETRE = 7; // la fenêtre fait FENETRE × FENETRE tuiles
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
export function niveauTuiles(rayonPx: number, latDeg: number, niveauMax: number): number {
  const mParPixelEcran = RAYON_TERRE_M / rayonPx; // mètres représentés par un pixel de l'écran
  const cosLat = Math.max(0.05, Math.cos((latDeg * Math.PI) / 180)); // Mercator grossit vers les pôles
  const z = Math.round(Math.log2((METRES_PAR_PIXEL_NIVEAU_0 * cosLat) / mParPixelEcran)); // niveau le plus proche
  return Math.min(niveauMax, Math.max(NIVEAU_MIN, z)); // dans les limites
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

export interface SourceTuiles {
  nom: string; // nom court, pour l'affichage
  niveauMax: number; // niveau le plus fin disponible
  url: (z: number, x: number, y: number) => string; // adresse d'une tuile
}

// Sources de tuiles satellite, par ordre de préférence : la première, et à défaut la suivante.
export const SOURCES: SourceTuiles[] = [
  {
    nom: 'Sentinel-2 (EOX)', // images de l'Union européenne, 10 m par pixel au mieux
    niveauMax: 12,
    url: (z, x, y) => `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2020_3857/default/g/${z}/${y}/${x}.jpg`, // niveau/ligne/colonne
  },
  {
    nom: 'Blue Marble (NASA)', // images de la NASA, environ 500 m par pixel
    niveauMax: 8,
    url: (z, x, y) => `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_NextGeneration/default/GoogleMapsCompatible_Level8/${z}/${y}/${x}.jpeg`, // niveau/ligne/colonne
  },
];

// Tuiles OpenStreetMap : jamais affichées, lues seulement pour résumer chaque hexagone en pictogrammes.
export const SOURCE_DONNEES: SourceTuiles = {
  nom: 'OpenStreetMap', // données libres, © les contributeurs d'OpenStreetMap (ODbL)
  niveauMax: 19,
  url: (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`, // niveau/colonne/ligne
};
export const NIVEAU_DONNEES = 13; // niveau des tuiles lues (environ 18 m par pixel : une case de 1 km fait environ 55 pixels)

// Tuiles OpenStreetMap lues pour redessiner le sol (jamais affichées telles quelles) : niveau 16 au plus.
export const SOURCE_SOL: SourceTuiles = { ...SOURCE_DONNEES, niveauMax: 16 };
