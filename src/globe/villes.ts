// Logique pure des villes du globe (sans DOM ni réseau) : quelles villes montrer selon le zoom, et où poser les noms.

export type Ville = [lon: number, lat: number, nom: string, populationMilliers: number, capitale: number]; // une ligne du fichier

// Population minimale (en milliers) des villes montrées à ce zoom : plus on zoome, plus on voit de petites villes.
export function seuilPopulation(zoom: number): number {
  if (zoom < 3) return Infinity; // globe entier : pas de villes
  if (zoom < 6) return 3000; // niveau pays : les très grandes villes
  if (zoom < 10) return 1000; // niveau région qui approche : plus d'un million
  if (zoom < 20) return 200; // niveau région : les grandes villes
  if (zoom < 40) return 100; // près : les villes de plus de 100 000 habitants
  return 0; // dernier niveau : toutes les localités du fichier, petites villes comprises
}

export interface Candidate {
  x: number; // position à l'écran (pixels)
  y: number;
  nom: string; // nom de la ville
  pop: number; // population (milliers)
  capitale: boolean; // capitale de pays ?
}

export interface Etiquette extends Candidate {
  largeur: number; // largeur du nom (pixels)
}

// Choisit les noms à écrire : les plus peuplées d'abord (capitales en priorité), sans chevauchement entre noms ni avec le bord de l'écran.
export interface Zone {
  x0: number; // rectangle réservé (par exemple le titre du pays), où aucun nom de ville ne doit tomber
  y0: number;
  x1: number;
  y1: number;
}

export function placerEtiquettes(candidates: Candidate[], largeurTexte: (nom: string) => number, w: number, h: number, reserves: Zone[] = [], hauteur = 14, marge = 4): Etiquette[] {
  const ordre = [...candidates].sort((a, b) => Number(b.capitale) - Number(a.capitale) || b.pop - a.pop); // importantes d'abord
  const posees: Etiquette[] = []; // résultat
  for (const c of ordre) {
    if (c.x < 0 || c.y < 0 || c.x > w || c.y > h) continue; // hors écran
    const largeur = largeurTexte(c.nom); // largeur du nom
    // Le nom s'écrit à droite du point : on compare les rectangles.
    const g = { x0: c.x, x1: c.x + 8 + largeur, y0: c.y - hauteur / 2, y1: c.y + hauteur / 2 }; // rectangle du point et du nom
    if (g.x1 > w) continue; // le nom sortirait de l'écran
    if (reserves.some((z) => g.x0 < z.x1 && g.x1 > z.x0 && g.y0 < z.y1 && g.y1 > z.y0)) continue; // tombe sur une zone réservée
    const gene = posees.some((p) => g.x0 < p.x + 8 + p.largeur + marge && g.x1 + marge > p.x && g.y0 < p.y + hauteur / 2 + marge && g.y1 + marge > p.y - hauteur / 2); // chevauche un nom déjà posé ?
    if (!gene) posees.push({ ...c, largeur }); // on le garde
  }
  return posees;
}

// Échelle à afficher : longueur ronde en km (1, 2, 5 × 10^n) et sa largeur en pixels, pour un rayon de globe donné (pixels par rayon terrestre).
export function echelle(rayonPx: number, largeurVoulue = 100): { km: number; px: number; texte: string } {
  const kmParPixel = 6371 / rayonPx; // kilomètres représentés par un pixel au centre
  const brut = kmParPixel * largeurVoulue; // longueur voulue en km
  const puissance = 10 ** Math.floor(Math.log10(brut)); // ordre de grandeur
  const mantisse = brut / puissance; // entre 1 et 10
  const km = (mantisse >= 5 ? 5 : mantisse >= 2 ? 2 : 1) * puissance; // longueur ronde juste en dessous
  const texte = km >= 1 ? `${km} km` : `${Math.round(km * 1000)} m`; // texte lisible
  return { km, px: km / kmParPixel, texte };
}

// Population minimale (en milliers) des localités montrées au dernier niveau : de plus en plus de petites localités en zoomant.
export function seuilLocalites(zoom: number): number {
  if (zoom < 40) return Infinity; // pas encore : on utilise la liste des grandes villes
  if (zoom < 80) return 5; // 5 000 habitants et plus
  return 1; // 1 000 habitants et plus : tout le fichier
}

// Noms des carrés de 5° (« ix_iy ») qui couvrent la vue : centre en degrés, rayon angulaire visible en radians. Au plus 16 carrés.
export function carresVisibles(lonDeg: number, latDeg: number, rhoRad: number): string[] {
  const dLat = (rhoRad * 180) / Math.PI; // demi-hauteur en degrés
  const dLon = Math.min(180, dLat / Math.max(0.05, Math.cos((latDeg * Math.PI) / 180))); // demi-largeur en degrés (plus large près des pôles)
  const iy0 = Math.max(0, Math.floor((latDeg - dLat + 90) / 5)); // première ligne de carrés
  const iy1 = Math.min(35, Math.floor((latDeg + dLat + 90) / 5)); // dernière ligne
  const ix0 = Math.floor((lonDeg - dLon + 180) / 5); // première colonne (peut être négative : on boucle)
  const ix1 = Math.floor((lonDeg + dLon + 180) / 5); // dernière colonne
  const noms: string[] = []; // résultat
  for (let iy = iy0; iy <= iy1; iy++) {
    for (let ix = ix0; ix <= ix1 && ix - ix0 < 72; ix++) {
      noms.push(`${((ix % 72) + 72) % 72}_${iy}`); // colonne ramenée entre 0 et 71
      if (noms.length >= 16) return noms; // limite
    }
  }
  return noms;
}
