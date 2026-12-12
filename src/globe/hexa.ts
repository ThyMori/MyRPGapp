// Logique pure de la grille d'hexagones du globe (sans DOM ni réseau) : cases dont les centres voisins sont à 1 km, pointe en haut.
// Le monde est découpé en fuseaux de 2° de longitude. Dans chaque fuseau, les distances sont celles d'une projection sinusoïdale
// centrée sur le milieu du fuseau (x = distance le long du parallèle, y = distance le long du méridien) : les cases s'y paveront
// exactement, sans décalage d'une ligne à l'autre. À la limite de deux fuseaux, les cases ne se raccordent pas (une coupure tous les 2°).

export const ENTRE_CENTRES_KM = 1; // distance du centre d'une case au centre de sa voisine
export const RAYON_HEXA_KM = ENTRE_CENTRES_KM / Math.sqrt(3); // rayon d'une case (du centre à un sommet), environ 577 m
export const LARGEUR_HEXAS_KM = 25; // les cases apparaissent quand l'écran fait au plus cette largeur
export const LARGEUR_FUSEAU = 2; // largeur d'un fuseau en degrés de longitude
const RAYON_TERRE_KM = 6371; // rayon de la Terre
const RAD = Math.PI / 180; // degrés → radians

export type Hexa = { zone: number; ligne: number; colonne: number }; // identifiant d'une case : fuseau, ligne, colonne

// Numéro du fuseau d'une longitude (en degrés).
export function zoneDe(lonDeg: number): number {
  return Math.floor((((lonDeg + 180) % 360) + 360) % 360 / LARGEUR_FUSEAU); // 0 à 179
}

// Longitude du méridien central d'un fuseau.
function meridien(zone: number): number {
  return zone * LARGEUR_FUSEAU - 180 + LARGEUR_FUSEAU / 2; // milieu du fuseau
}

function cosLat(latDeg: number): number {
  return Math.max(Math.cos(latDeg * RAD), 0.01); // jamais nul près des pôles
}

// Plan du fuseau → longitude, latitude (degrés).
function dePlan(zone: number, xKm: number, yKm: number): { lon: number; lat: number } {
  const lat = (yKm / RAYON_TERRE_KM) / RAD; // latitude
  return { lon: meridien(zone) + xKm / (RAYON_TERRE_KM * cosLat(lat)) / RAD, lat }; // longitude
}

// Longitude, latitude → plan du fuseau.
function versPlan(zone: number, lonDeg: number, latDeg: number): { x: number; y: number } {
  return { x: (((lonDeg - meridien(zone)) * RAD) * RAYON_TERRE_KM) * cosLat(latDeg), y: latDeg * RAD * RAYON_TERRE_KM }; // kilomètres
}

// Centre d'une case dans le plan de son fuseau.
function centrePlan(h: Hexa): { x: number; y: number } {
  const impair = ((h.ligne % 2) + 2) % 2; // 1 pour les lignes impaires, décalées d'une demi-case
  return { x: (h.colonne + impair * 0.5) * ENTRE_CENTRES_KM, y: h.ligne * 1.5 * RAYON_HEXA_KM };
}

// Longitude et latitude du centre d'une case.
export function centreHexa(h: Hexa): { lon: number; lat: number } {
  const c = centrePlan(h); // centre dans le plan
  return dePlan(h.zone, c.x, c.y);
}

// Les six sommets d'une case (lon, lat), dans l'ordre du tour. Deux cases voisines d'un même fuseau partagent exactement leurs sommets.
export function sommetsHexa(h: Hexa): [number, number][] {
  const c = centrePlan(h); // centre dans le plan
  const s: [number, number][] = []; // sommets
  for (let k = 0; k < 6; k++) {
    const a = ((30 + 60 * k) * Math.PI) / 180; // angle du sommet (pointe en haut)
    const p = dePlan(h.zone, c.x + RAYON_HEXA_KM * Math.cos(a), c.y + RAYON_HEXA_KM * Math.sin(a)); // sommet
    s.push([p.lon, p.lat]);
  }
  return s;
}

// La case qui contient un point (cherche parmi les voisines celle dont le centre est le plus proche).
export function hexaDe(lon: number, lat: number): Hexa {
  const zone = zoneDe(lon); // fuseau du point
  const p = versPlan(zone, lon, lat); // position dans le plan
  const l0 = Math.round(p.y / (1.5 * RAYON_HEXA_KM)); // ligne la plus proche
  let meilleur: Hexa = { zone, ligne: l0, colonne: 0 }; // meilleure case
  let dMin = Infinity; // plus petite distance
  for (let l = l0 - 1; l <= l0 + 1; l++) {
    const impair = ((l % 2) + 2) % 2; // décalage de la ligne
    const c0 = Math.round(p.x / ENTRE_CENTRES_KM - impair * 0.5); // colonne la plus proche
    for (let c = c0 - 1; c <= c0 + 1; c++) {
      const h = { zone, ligne: l, colonne: c }; // candidate
      const q = centrePlan(h); // son centre
      const d = Math.hypot(q.x - p.x, q.y - p.y); // distance
      if (d < dMin) { dMin = d; meilleur = h; } // on garde la plus proche
    }
  }
  return meilleur;
}

// Toutes les cases dont le centre est dans un rectangle autour d'un point (demi-largeur et demi-hauteur en km).
export function hexasVisibles(lon: number, lat: number, demiLargeurKm: number, demiHauteurKm: number): Hexa[] {
  const marge = 2 * RAYON_HEXA_KM; // on garde les cases qui débordent un peu
  const dLat = (demiHauteurKm + marge) / RAYON_TERRE_KM / RAD; // demi-hauteur en degrés
  const latMax = Math.min(85, Math.abs(lat) + dLat); // latitude la plus extrême du rectangle (là où les degrés de longitude sont les plus larges)
  const dLon = (demiLargeurKm + marge) / (RAYON_TERRE_KM * cosLat(latMax)) / RAD; // demi-largeur en degrés
  const liste: Hexa[] = []; // cases
  const z0 = Math.floor((lon - dLon + 180) / LARGEUR_FUSEAU); const z1 = Math.floor((lon + dLon + 180) / LARGEUR_FUSEAU); // fuseaux touchés
  for (let zz = z0; zz <= z1; zz++) {
    const zone = ((zz % 180) + 180) % 180; // fuseau (le monde boucle)
    const decalage = (zz - zone) * LARGEUR_FUSEAU; // longitudes au-delà de 180° (monde bouclé)
    const lMin = Math.floor(((lat - dLat) * RAD * RAYON_TERRE_KM) / (1.5 * RAYON_HEXA_KM)); // première ligne
    const lMax = Math.ceil(((lat + dLat) * RAD * RAYON_TERRE_KM) / (1.5 * RAYON_HEXA_KM)); // dernière ligne
    for (let l = lMin; l <= lMax; l++) {
      const la = (l * 1.5 * RAYON_HEXA_KM / RAYON_TERRE_KM) / RAD; // latitude de la ligne
      const impair = ((l % 2) + 2) % 2; // décalage de la ligne
      const cMin = Math.floor(((lon - decalage - meridien(zone)) * RAD * RAYON_TERRE_KM * cosLat(la) - (demiLargeurKm + marge)) / ENTRE_CENTRES_KM - impair * 0.5 - 1); // première colonne
      const cMax = Math.ceil(((lon - decalage - meridien(zone)) * RAD * RAYON_TERRE_KM * cosLat(la) + (demiLargeurKm + marge)) / ENTRE_CENTRES_KM - impair * 0.5 + 1); // dernière colonne
      for (let c = cMin; c <= cMax; c++) {
        const h = { zone, ligne: l, colonne: c }; // candidate
        const ce = centreHexa(h); // son centre
        if (ce.lon < zone * LARGEUR_FUSEAU - 180 || ce.lon >= (zone + 1) * LARGEUR_FUSEAU - 180) continue; // le centre doit rester dans son fuseau
        liste.push(h);
      }
    }
  }
  return liste;
}
