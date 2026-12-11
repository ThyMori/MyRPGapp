// Passage entre les mètres du jeu et les coordonnées réelles (latitude, longitude), et lecture des tuiles de relief. Fonctions pures.

export interface LatLon {
  lat: number; // latitude en degrés (nord positif)
  lon: number; // longitude en degrés (est positif)
}

const M_PAR_DEG_LAT = 110540; // mètres par degré de latitude (valeur moyenne en France)
const M_PAR_DEG_LON_EQ = 111320; // mètres par degré de longitude à l'équateur

// Point en mètres autour d'une origine : x vers l'est, y vers le SUD (comme l'écran).
export function versLatLon(origine: LatLon, xm: number, ym: number): LatLon {
  return {
    lat: origine.lat - ym / M_PAR_DEG_LAT, // le sud est vers le bas de l'écran
    lon: origine.lon + xm / (M_PAR_DEG_LON_EQ * Math.cos((origine.lat * Math.PI) / 180)), // la longueur d'un degré de longitude dépend de la latitude
  };
}

// Opération inverse.
export function versMetres(origine: LatLon, p: LatLon): { x: number; y: number } {
  return {
    x: (p.lon - origine.lon) * M_PAR_DEG_LON_EQ * Math.cos((origine.lat * Math.PI) / 180), // est
    y: -(p.lat - origine.lat) * M_PAR_DEG_LAT, // sud
  };
}

// Tuile de la carte « Web Mercator » qui contient un point, avec la position (0 à 1) dans la tuile.
export function tuileDe(p: LatLon, z: number): { x: number; y: number; fx: number; fy: number } {
  const n = 2 ** z; // nombre de tuiles par côté
  const lat = (Math.max(-85.0511, Math.min(85.0511, p.lat)) * Math.PI) / 180; // latitude limitée au domaine du Mercator
  const xf = ((p.lon + 180) / 360) * n; // position fractionnaire horizontale
  const yf = ((1 - Math.log(Math.tan(lat) + 1 / Math.cos(lat)) / Math.PI) / 2) * n; // position fractionnaire verticale
  const x = Math.floor(xf); // numéro de colonne
  const y = Math.floor(yf); // numéro de rangée
  return { x, y, fx: xf - x, fy: yf - y }; // tuile et position dedans
}

// Altitude (mètres) codée dans un pixel d'une tuile « Terrarium » : (R × 256 + G + B / 256) − 32768.
export function decoderTerrarium(r: number, g: number, b: number): number {
  return r * 256 + g + b / 256 - 32768; // altitude
}

// Adresse d'une tuile de relief Terrarium (données ouvertes, hébergées par Amazon).
export function urlRelief(z: number, x: number, y: number): string {
  return `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`; // tuile PNG de 256 × 256 pixels
}
