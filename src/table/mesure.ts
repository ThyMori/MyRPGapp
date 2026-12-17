// Mesure de distances sur une carte (ligne droite ou ligne brisée). Pur, sans DOM. Les points sont en LARGEURS DE CARTE (largeur = 1).
import { uniteTexte, type GrilleCarte } from './grilleCarte'; // réglage de la grille = échelle de la carte

export const MAX_POINTS = 200; // plafond de points d'une mesure

// Un point de la mesure, en largeurs de carte.
export interface PointMesure { x: number; y: number }

// La mesure n'est possible que si une échelle est définie : grille affichée, échelle et taille valides.
export function echelleDefinie(g: GrilleCarte | undefined): g is GrilleCarte {
  return g !== undefined && g.actif && g.echelle > 0 && g.taille > 0; // grille allumée = échelle voulue
}

// Combien de l'unité de la carte vaut une largeur de carte.
export function unitesParLargeur(g: GrilleCarte): number {
  return g.echelle / g.taille; // « 1 hexagone = echelle » et un hexagone = taille largeurs
}

// Longueur d'un segment, en largeurs de carte.
export function longueurSegment(a: PointMesure, b: PointMesure): number {
  return Math.hypot(b.x - a.x, b.y - a.y); // distance euclidienne
}

// Longueurs de chaque segment d'une ligne brisée (n points → n−1 longueurs).
export function longueursSegments(pts: readonly PointMesure[]): number[] {
  const r: number[] = []; // résultat
  for (let i = 1; i < pts.length; i++) r.push(longueurSegment(pts[i - 1], pts[i])); // un segment par paire
  return r; // longueurs
}

// Longueur totale d'une ligne brisée, en largeurs de carte.
export function longueurTotale(pts: readonly PointMesure[]): number {
  return longueursSegments(pts).reduce((s, v) => s + v, 0); // somme
}

// Distance cumulée à chaque point (0 au premier).
export function cumuls(pts: readonly PointMesure[]): number[] {
  let s = 0; // total courant
  return pts.map((p, i) => { if (i > 0) s += longueurSegment(pts[i - 1], p); return s; }); // cumul
}

// Texte d'une distance réelle : « 12,3 km ». Les mètres se montrent en km au-delà de 10 km ; sous 1 km pour les km on passe en m.
export function distanceTexte(valeur: number, unite: GrilleCarte['unite']): string {
  let v = Number.isFinite(valeur) && valeur > 0 ? valeur : 0; // valeur sûre
  let u = unite; // unité d'affichage
  if (u === 'm' && v >= 10000) { v /= 1000; u = 'km'; } // grands nombres de mètres
  else if (u === 'km' && v < 1 && v > 0) { v *= 1000; u = 'm'; } // moins d'un km
  else if (u === 'mi' && v < 0.1 && v > 0) { v *= 5280; return `${arrondi(v)} ft`; } // moins d'un dixième de mile : pieds
  return `${arrondi(v)} ${uniteTexte(u)}`; // valeur et unité
}

// Arrondi lisible (3 chiffres significatifs), virgule française.
function arrondi(n: number): string {
  return String(Number(n.toPrecision(3))).replace('.', ','); // texte
}

// Distance réelle d'une longueur en largeurs de carte, en texte.
export function longueurEnTexte(largeurs: number, g: GrilleCarte): string {
  return distanceTexte(largeurs * unitesParLargeur(g), g.unite); // convertit puis écrit
}

// Ajoute un point (borné, coordonnées finies).
export function ajouterPoint(pts: readonly PointMesure[], p: PointMesure): PointMesure[] {
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || pts.length >= MAX_POINTS) return [...pts]; // refusé
  return [...pts, { x: p.x, y: p.y }]; // nouvelle liste
}

// Retire le dernier point.
export function retirerDernier(pts: readonly PointMesure[]): PointMesure[] {
  return pts.slice(0, -1); // sans le dernier
}

// Ce qu'il faut savoir d'une carte posée sur la table pour y mesurer (sous-ensemble de ObjetCarte).
export interface CartePosee { x: number; y: number; w: number; iw: number; ih: number; rogne: { x: number; y: number; w: number; h: number } }

// Point du canevas (wx, wy) → point en largeurs de l'image entière, ou null s'il tombe hors de la partie visible de la carte.
export function pointDeCarte(o: CartePosee, wx: number, wy: number): PointMesure | null {
  if (!Number.isFinite(wx) || !Number.isFinite(wy) || o.w <= 0 || o.rogne.w <= 0 || o.iw <= 0 || o.ih <= 0) return null; // données absurdes
  const h = (o.w * (o.rogne.h * o.ih)) / (o.rogne.w * o.iw); // hauteur affichée
  if (wx < o.x || wx > o.x + o.w || wy < o.y || wy > o.y + h) return null; // hors de la carte
  const ratio = o.iw / o.ih; // largeur / hauteur de l'image
  return { x: o.rogne.x + ((wx - o.x) / o.w) * o.rogne.w, y: o.rogne.y / ratio + ((wy - o.y) / o.w) * o.rogne.w }; // en largeurs d'image
}

// Point en largeurs d'image → point du canevas (l'inverse de pointDeCarte).
export function pointVersCanevas(o: CartePosee, p: PointMesure): PointMesure {
  const ratio = o.iw / o.ih; // largeur / hauteur de l'image
  return { x: o.x + ((p.x - o.rogne.x) / o.rogne.w) * o.w, y: o.y + ((p.y - o.rogne.y / ratio) / o.rogne.w) * o.w }; // sur le canevas
}
