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
  prioritaire?: boolean; // à nommer avant toutes les autres (par exemple la localité où se trouve le joueur)
}

export type Cote = 'droite' | 'gauche' | 'haut' | 'bas' | 'hautDroite' | 'hautGauche' | 'basDroite' | 'basGauche'; // où s'écrit le nom par rapport au point

export interface Etiquette extends Candidate {
  largeur: number; // largeur du nom (pixels)
  cote: Cote; // côté choisi
}

export interface Zone {
  x0: number; // rectangle réservé (par exemple le titre du pays), où aucun nom de ville ne doit tomber
  y0: number;
  x1: number;
  y1: number;
}

export interface OptionsPlacement {
  hauteur?: number; // hauteur d'une ligne de texte (pixels)
  marge?: number; // espace minimal entre deux noms (pixels)
  cotes?: Cote[]; // côtés essayés, dans l'ordre
}

// Rectangle occupé par le point et son nom, selon le côté.
function rectangle(c: Candidate, largeur: number, cote: Cote, hauteur: number): Zone {
  const r = 4; // rayon du point
  if (cote === 'droite') return { x0: c.x - r, x1: c.x + 8 + largeur, y0: c.y - hauteur / 2, y1: c.y + hauteur / 2 };
  if (cote === 'gauche') return { x0: c.x - 8 - largeur, x1: c.x + r, y0: c.y - hauteur / 2, y1: c.y + hauteur / 2 };
  if (cote === 'haut') return { x0: Math.min(c.x - r, c.x - largeur / 2), x1: Math.max(c.x + r, c.x + largeur / 2), y0: c.y - 8 - hauteur, y1: c.y + r };
  if (cote === 'bas') return { x0: Math.min(c.x - r, c.x - largeur / 2), x1: Math.max(c.x + r, c.x + largeur / 2), y0: c.y - r, y1: c.y + 8 + hauteur };
  // Diagonales : le nom est décalé en haut ou en bas, et commence ou finit au niveau du point.
  const haut = cote === 'hautDroite' || cote === 'hautGauche'; // au-dessus ?
  const droite = cote === 'hautDroite' || cote === 'basDroite'; // à droite ?
  return { x0: droite ? c.x - r : c.x - largeur - 2, x1: droite ? c.x + largeur + 2 : c.x + r, y0: haut ? c.y - r - hauteur : c.y - r, y1: haut ? c.y + r : c.y + r + hauteur }; // diagonale
}

// Choisit les noms à écrire : les plus peuplées d'abord (capitales en priorité). Chaque nom essaie plusieurs côtés du point ; il est écarté si tous chevauchent un nom déjà posé, une zone réservée ou le bord de l'écran.
export function placerEtiquettes(candidates: Candidate[], largeurTexte: (nom: string) => number, w: number, h: number, reserves: Zone[] = [], options: OptionsPlacement = {}): Etiquette[] {
  const hauteur = options.hauteur ?? 14; // hauteur d'une ligne
  const marge = options.marge ?? 4; // espace entre noms
  const cotes = options.cotes ?? ['droite', 'gauche', 'haut', 'bas', 'hautDroite', 'hautGauche', 'basDroite', 'basGauche']; // côtés essayés
  const ordre = [...candidates].sort((a, b) => Number(!!b.prioritaire) - Number(!!a.prioritaire) || Number(b.capitale) - Number(a.capitale) || b.pop - a.pop); // la localité du joueur, puis les capitales, puis les plus peuplées
  const posees: { e: Etiquette; z: Zone }[] = []; // résultat avec rectangles
  for (const c of ordre) {
    if (c.x < 0 || c.y < 0 || c.x > w || c.y > h) continue; // hors écran
    const largeur = largeurTexte(c.nom); // largeur du nom
    // Premier passage : on évite aussi de recouvrir le point d'une autre localité ; si aucun côté ne convient, second passage sans cette précaution.
    let choisi = false; // un côté a-t-il été trouvé ?
    for (const strict of [true, false]) {
      if (choisi) break;
      for (const cote of cotes) {
        const g = rectangle(c, largeur, cote, hauteur); // rectangle pour ce côté
        if (g.x0 < 0 || g.x1 > w || g.y0 < 0 || g.y1 > h) continue; // sortirait de l'écran
        if (reserves.some((z) => g.x0 < z.x1 && g.x1 > z.x0 && g.y0 < z.y1 && g.y1 > z.y0)) continue; // zone réservée
        if (posees.some((p) => g.x0 < p.z.x1 + marge && g.x1 + marge > p.z.x0 && g.y0 < p.z.y1 + marge && g.y1 + marge > p.z.y0)) continue; // chevauche un nom déjà posé
        if (strict && candidates.some((o) => o !== c && Math.hypot(o.x - c.x, o.y - c.y) > 6 && o.x > g.x0 - 2 && o.x < g.x1 + 2 && o.y > g.y0 - 2 && o.y < g.y1 + 2)) continue; // recouvrirait le point d'une autre localité
        posees.push({ e: { ...c, largeur, cote }, z: g }); // côté libre : on le garde
        choisi = true;
        break;
      }
    }
  }
  return posees.map((p) => p.e);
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
  if (zoom < 80) return 2; // 2 000 habitants et plus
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
