// Logique pure de la grille d'hexagones du globe (sans DOM ni réseau) : cases dont les centres voisins sont à 1 km, pointe en haut.

export const ENTRE_CENTRES_KM = 1; // distance du centre d'une case au centre de sa voisine
export const RAYON_HEXA_KM = ENTRE_CENTRES_KM / Math.sqrt(3); // rayon d'une case (du centre à un sommet), environ 577 m
export const LARGEUR_HEXAS_KM = 50; // les cases apparaissent quand l'écran fait au plus cette largeur
const KM_PAR_DEGRE = 111.195; // longueur d'un degré de latitude (Terre de 6371 km)

export type Hexa = { ligne: number; colonne: number }; // identifiant d'une case

// Latitude du centre d'une ligne : les lignes sont espacées de 1,5 rayon.
export function latitudeLigne(ligne: number): number {
  return (ligne * 1.5 * RAYON_HEXA_KM) / KM_PAR_DEGRE; // en degrés
}

// Longueur d'un degré de longitude à cette latitude (en km).
function kmParDegreLon(lat: number): number {
  return KM_PAR_DEGRE * Math.max(Math.cos((lat * Math.PI) / 180), 0.01); // jamais nul près des pôles
}

// Longitude du centre d'une case (les lignes impaires sont décalées d'une demi-case).
export function centreHexa(h: Hexa): { lon: number; lat: number } {
  const lat = latitudeLigne(h.ligne); // latitude de la ligne
  const pas = (Math.sqrt(3) * RAYON_HEXA_KM) / kmParDegreLon(lat); // largeur d'une case en degrés de longitude
  return { lon: (h.colonne + (Math.abs(h.ligne) % 2) * 0.5) * pas, lat }; // centre
}

// Les six sommets d'une case (lon, lat), dans l'ordre du tour.
export function sommetsHexa(h: Hexa): [number, number][] {
  const c = centreHexa(h); // centre de la case
  const kLon = kmParDegreLon(c.lat); // km par degré de longitude ici
  const s: [number, number][] = []; // sommets
  for (let k = 0; k < 6; k++) {
    const a = ((30 + 60 * k) * Math.PI) / 180; // angle du sommet (pointe en haut)
    s.push([c.lon + (RAYON_HEXA_KM * Math.cos(a)) / kLon, c.lat + (RAYON_HEXA_KM * Math.sin(a)) / KM_PAR_DEGRE]); // sommet
  }
  return s;
}

// La case qui contient un point (cherche parmi les voisines celle dont le centre est le plus proche).
export function hexaDe(lon: number, lat: number): Hexa {
  const l0 = Math.round((lat * KM_PAR_DEGRE) / (1.5 * RAYON_HEXA_KM)); // ligne la plus proche
  let meilleur: Hexa = { ligne: l0, colonne: 0 }; // meilleure case
  let dMin = Infinity; // plus petite distance
  for (let l = l0 - 1; l <= l0 + 1; l++) {
    const la = latitudeLigne(l); // latitude de la ligne
    const pas = (Math.sqrt(3) * RAYON_HEXA_KM) / kmParDegreLon(la); // largeur d'une case en degrés
    const c0 = Math.round(lon / pas - (Math.abs(l) % 2) * 0.5); // colonne la plus proche
    for (let c = c0 - 1; c <= c0 + 1; c++) {
      const ce = centreHexa({ ligne: l, colonne: c }); // centre candidat
      let dl = ce.lon - lon; // écart de longitude
      dl = ((dl + 540) % 360) - 180; // ramené entre -180 et 180
      const d = Math.hypot(dl * kmParDegreLon(la), (ce.lat - lat) * KM_PAR_DEGRE); // distance en km
      if (d < dMin) { dMin = d; meilleur = { ligne: l, colonne: c }; } // on garde la plus proche
    }
  }
  return meilleur;
}

// Toutes les cases dont le centre est dans un rectangle autour d'un point (demi-largeur et demi-hauteur en km).
export function hexasVisibles(lon: number, lat: number, demiLargeurKm: number, demiHauteurKm: number): Hexa[] {
  const marge = 2 * RAYON_HEXA_KM; // on garde les cases qui débordent un peu
  const lMin = Math.floor(((lat - (demiHauteurKm + marge) / KM_PAR_DEGRE) * KM_PAR_DEGRE) / (1.5 * RAYON_HEXA_KM)); // première ligne
  const lMax = Math.ceil(((lat + (demiHauteurKm + marge) / KM_PAR_DEGRE) * KM_PAR_DEGRE) / (1.5 * RAYON_HEXA_KM)); // dernière ligne
  const liste: Hexa[] = []; // cases
  for (let l = lMin; l <= lMax; l++) {
    const la = latitudeLigne(l); // latitude de la ligne
    const kLon = kmParDegreLon(la); // km par degré de longitude
    const pas = (Math.sqrt(3) * RAYON_HEXA_KM) / kLon; // largeur d'une case en degrés
    const demi = (demiLargeurKm + marge) / kLon; // demi-largeur en degrés
    const cMin = Math.floor((lon - demi) / pas - 1); // première colonne
    const cMax = Math.ceil((lon + demi) / pas + 1); // dernière colonne
    for (let c = cMin; c <= cMax; c++) liste.push({ ligne: l, colonne: c }); // une case
  }
  return liste;
}
