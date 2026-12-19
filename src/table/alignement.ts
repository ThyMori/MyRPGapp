// Alignement, tailles et rangement d'objets de la table : fonctions pures sur des boîtes (rectangles), sans DOM ni état du jeu.
// Toutes rendent de NOUVELLES boîtes dans le même ordre ; une boîte garde son rapport largeur / hauteur (aucun objet n'est déformé).

// Une boîte : un objet de la table vu comme un rectangle du canevas ((x, y) = coin haut gauche).
export interface Rect4 {
  id: string; // identifiant de l'objet
  x: number; // bord gauche
  y: number; // bord haut
  w: number; // largeur
  h: number; // hauteur
}

export type Cote = 'gauche' | 'droite' | 'haut' | 'bas' | 'centreH' | 'centreV'; // où caler
export type Dimension = 'largeur' | 'hauteur' | 'taille'; // ce qu'on égalise
export type Reference = 'plusGrande' | 'plusPetite' | 'moyenne'; // sur quoi on s'aligne

// Le plus petit rectangle qui contient toutes les boîtes (null s'il n'y en a aucune).
export function englobante<T extends Rect4>(bs: readonly T[]): { x: number; y: number; w: number; h: number } | null {
  if (bs.length === 0) return null; // rien à entourer
  const x0 = Math.min(...bs.map((b) => b.x)), y0 = Math.min(...bs.map((b) => b.y)); // coin haut gauche
  const x1 = Math.max(...bs.map((b) => b.x + b.w)), y1 = Math.max(...bs.map((b) => b.y + b.h)); // coin bas droit
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; // le rectangle
}

// Cale toutes les boîtes sur un côté du groupe (le plus à gauche, le plus haut…) ou sur son milieu.
export function caler<T extends Rect4>(bs: readonly T[], cote: Cote): T[] {
  const g = englobante(bs); // le groupe
  if (!g) return []; // rien
  return bs.map((b) => {
    switch (cote) {
      case 'gauche': return { ...b, x: g.x }; // bord gauche commun
      case 'droite': return { ...b, x: g.x + g.w - b.w }; // bord droit commun
      case 'haut': return { ...b, y: g.y }; // bord haut commun
      case 'bas': return { ...b, y: g.y + g.h - b.h }; // bord bas commun
      case 'centreH': return { ...b, x: g.x + g.w / 2 - b.w / 2 }; // même axe vertical
      default: return { ...b, y: g.y + g.h / 2 - b.h / 2 }; // même axe horizontal
    }
  });
}

// Répartit les boîtes à égale distance l'une de l'autre : la première et la dernière ne bougent pas (il en faut trois au moins).
export function repartir<T extends Rect4>(bs: readonly T[], axe: 'h' | 'v'): T[] {
  if (bs.length < 3) return [...bs]; // à deux, rien à répartir
  const h = axe === 'h'; // horizontal ?
  const debut = (b: Rect4): number => (h ? b.x : b.y); // bord de départ
  const long = (b: Rect4): number => (h ? b.w : b.h); // longueur sur l'axe
  const triees = [...bs].sort((a, b) => debut(a) + long(a) / 2 - (debut(b) + long(b) / 2)); // de gauche à droite (ou de haut en bas) selon le centre
  const premier = triees[0], dernier = triees[triees.length - 1]; // les deux extrémités
  const total = debut(dernier) + long(dernier) - debut(premier); // étendue
  const vide = (total - triees.reduce((s, b) => s + long(b), 0)) / (triees.length - 1); // espace égal entre deux boîtes
  const nouveau = new Map<string, number>(); // id → nouveau bord de départ
  let curseur = debut(premier); // où poser la suivante
  for (const b of triees) { nouveau.set(b.id, curseur); curseur += long(b) + vide; } // pose à la suite
  return bs.map((b) => (h ? { ...b, x: nouveau.get(b.id) ?? b.x } : { ...b, y: nouveau.get(b.id) ?? b.y })); // même ordre qu'au départ
}

// La mesure d'une boîte pour une dimension (« taille » = côté du carré de même surface).
export function mesure(b: Rect4, d: Dimension): number {
  return d === 'largeur' ? b.w : d === 'hauteur' ? b.h : Math.sqrt(Math.max(0, b.w * b.h)); // la mesure choisie
}

// La valeur visée : la plus grande, la plus petite ou la moyenne des mesures.
export function cible(bs: readonly Rect4[], d: Dimension, ref: Reference): number {
  const m = bs.map((b) => mesure(b, d)); // toutes les mesures
  if (m.length === 0) return 0; // rien
  if (ref === 'plusGrande') return Math.max(...m); // la plus grande
  if (ref === 'plusPetite') return Math.min(...m); // la plus petite
  return m.reduce((s, v) => s + v, 0) / m.length; // la moyenne
}

// Donne la même largeur, hauteur ou taille à toutes les boîtes. Le rapport de chacune est gardé ; le coin haut gauche ne bouge pas.
export function uniformiser<T extends Rect4>(bs: readonly T[], d: Dimension, ref: Reference): T[] {
  const but = cible(bs, d, ref); // valeur visée
  return bs.map((b) => {
    const m = mesure(b, d); // mesure actuelle
    if (!(m > 0) || !(but > 0)) return { ...b }; // boîte vide : on n'y touche pas
    const f = but / m; // facteur
    return { ...b, w: b.w * f, h: b.h * f }; // même rapport
  });
}

// Nombre de colonnes proposé pour n boîtes (un carré, un peu plus large que haut).
export function colonnesDefaut(n: number): number {
  return Math.max(1, Math.ceil(Math.sqrt(Math.max(1, n)))); // racine arrondie vers le haut
}

// Espace proposé entre deux boîtes : un vingtième de leur côté moyen.
export function espaceDefaut(bs: readonly Rect4[]): number {
  if (bs.length === 0) return 0; // rien
  return (bs.reduce((s, b) => s + Math.max(b.w, b.h), 0) / bs.length) / 20; // petit mais visible
}

// Range les boîtes en grille, dans l'ordre de lecture (de haut en bas puis de gauche à droite). La grille garde le coin haut gauche du groupe ; chaque boîte est centrée dans sa case.
export function grille<T extends Rect4>(bs: readonly T[], colonnes: number, espace: number): T[] {
  const g = englobante(bs); // le groupe
  if (!g) return []; // rien
  const cols = Math.max(1, Math.min(bs.length, Math.floor(Number.isFinite(colonnes) ? colonnes : 1))); // colonnes sûres
  const gap = Number.isFinite(espace) && espace > 0 ? espace : 0; // espace sûr
  const lecture = [...bs].sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2)); // du haut vers le bas
  const lignes: T[][] = []; // lignes de la grille
  for (let i = 0; i < lecture.length; i += cols) lignes.push(lecture.slice(i, i + cols).sort((a, b) => a.x + a.w / 2 - (b.x + b.w / 2))); // chaque ligne de gauche à droite
  const largeurs: number[] = []; // largeur de chaque colonne
  for (const l of lignes) l.forEach((b, i) => { largeurs[i] = Math.max(largeurs[i] ?? 0, b.w); }); // la plus large de la colonne
  const nouveau = new Map<string, { x: number; y: number }>(); // id → nouvelle place
  let y = g.y; // haut de la ligne courante
  for (const l of lignes) {
    const haut = Math.max(...l.map((b) => b.h)); // hauteur de la ligne
    let x = g.x; // gauche de la case courante
    l.forEach((b, i) => { nouveau.set(b.id, { x: x + (largeurs[i] - b.w) / 2, y: y + (haut - b.h) / 2 }); x += largeurs[i] + gap; }); // centrée dans sa case
    y += haut + gap; // ligne suivante
  }
  return bs.map((b) => ({ ...b, ...(nouveau.get(b.id) ?? { x: b.x, y: b.y }) })); // même ordre qu'au départ
}
