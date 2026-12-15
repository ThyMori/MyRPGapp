// Géométrie de la vue : déplacement, zoom à la molette, pincement à deux doigts. Fonctions pures, testées.
import { COORD_MAX, vueDepart, type ObjetTable, type Vue } from './model'; // types

export const ZOOM_MIN = 0.1; // on voit dix fois plus large que nature
export const ZOOM_MAX = 4; // on agrandit quatre fois

// Ramène le zoom dans ses limites (et remet une vue illisible à zéro).
export function borner(v: Vue): Vue {
  if (![v.tx, v.ty, v.zoom].every(Number.isFinite)) return vueDepart(); // valeur absurde : vue neutre
  const zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, v.zoom)); // zoom borné
  const lim = COORD_MAX * zoom; // les décalages restent raisonnables
  return { tx: Math.min(lim, Math.max(-lim, v.tx)), ty: Math.min(lim, Math.max(-lim, v.ty)), zoom }; // vue sûre
}

// Point de l'écran → point du canevas.
export function versCanevas(v: Vue, px: number, py: number): { x: number; y: number } {
  return { x: (px - v.tx) / v.zoom, y: (py - v.ty) / v.zoom }; // inverse de la transformation
}

// Point du canevas → point de l'écran.
export function versEcran(v: Vue, x: number, y: number): { px: number; py: number } {
  return { px: x * v.zoom + v.tx, py: y * v.zoom + v.ty }; // transformation
}

// Fait glisser la vue de (dx, dy) pixels.
export function deplacer(v: Vue, dx: number, dy: number): Vue {
  return borner({ ...v, tx: v.tx + dx, ty: v.ty + dy }); // décalage
}

// Zoome d'un facteur en gardant fixe le point (px, py) de l'écran (le point sous le doigt ou la souris ne bouge pas).
export function zoomerAutour(v: Vue, facteur: number, px: number, py: number): Vue {
  const zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, v.zoom * facteur)); // nouveau zoom borné
  const c = versCanevas(v, px, py); // point du canevas sous le curseur
  return borner({ zoom, tx: px - c.x * zoom, ty: py - c.y * zoom }); // le point reste sous le curseur
}

// Facteur de zoom d'un cran de molette (deltaMode 1 = lignes ; Ctrl = pincement du pavé tactile, plus sensible).
export function facteurMolette(deltaY: number, deltaMode: number, ctrl: boolean): number {
  const pixels = deltaMode === 1 ? deltaY * 16 : deltaMode === 2 ? deltaY * 400 : deltaY; // en pixels
  const borne = Math.max(-300, Math.min(300, pixels)); // un cran géant ne doit pas tout renverser
  return Math.exp(-borne * (ctrl ? 0.01 : 0.0015)); // exponentiel : monter puis descendre revient au même
}

// Un point d'écran.
export interface Pt { x: number; y: number }

// Vue pendant un pincement : a0/b0 = les deux doigts au début, a1/b1 = maintenant, v0 = la vue au début.
// Le point du canevas sous le milieu des doigts au départ reste sous le milieu actuel (déplacement + zoom en un geste).
export function pincer(v0: Vue, a0: Pt, b0: Pt, a1: Pt, b1: Pt): Vue {
  const d0 = Math.hypot(b0.x - a0.x, b0.y - a0.y); // écartement au début
  const d1 = Math.hypot(b1.x - a1.x, b1.y - a1.y); // écartement actuel
  const rapport = d0 > 1 ? d1 / d0 : 1; // doigts confondus au départ : pas de zoom
  const zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, v0.zoom * rapport)); // zoom borné
  const m0 = versCanevas(v0, (a0.x + b0.x) / 2, (a0.y + b0.y) / 2); // point du canevas au milieu de départ
  const mx = (a1.x + b1.x) / 2; // milieu actuel, horizontal
  const my = (a1.y + b1.y) / 2; // milieu actuel, vertical
  return borner({ zoom, tx: mx - m0.x * zoom, ty: my - m0.y * zoom }); // le point suit les doigts
}

// Vue centrée sur un point du canevas, dans une fenêtre de largeur × hauteur pixels.
export function centrerSur(x: number, y: number, zoom: number, largeur: number, hauteur: number): Vue {
  const z = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom)); // zoom borné
  return borner({ zoom: z, tx: largeur / 2 - x * z, ty: hauteur / 2 - y * z }); // le point au milieu de la fenêtre
}

// Vue qui cadre UN objet : il remplit la fenêtre (à la marge près), pour le lire et l'éditer à l'aise.
export function cadrer(o: { x: number; y: number; w: number; h: number }, largeur: number, hauteur: number, marge = 24): Vue {
  const zx = (largeur - 2 * marge) / Math.max(1, o.w); // zoom pour la largeur
  const zy = (hauteur - 2 * marge) / Math.max(1, o.h); // zoom pour la hauteur
  return centrerSur(o.x + o.w / 2, o.y + o.h / 2, Math.min(zx, zy), largeur, hauteur); // centré sur l'objet
}

// Vue qui montre tous les objets (avec une marge en pixels). Sans objet : vue neutre centrée sur l'origine.
export function toutVoir(objets: ObjetTable[], largeur: number, hauteur: number, marge = 40): Vue {
  if (!objets.length) return centrerSur(0, 0, 1, largeur, hauteur); // table vide
  const x0 = Math.min(...objets.map((o) => o.x)); // bord gauche
  const y0 = Math.min(...objets.map((o) => o.y)); // bord haut
  const x1 = Math.max(...objets.map((o) => o.x + o.w)); // bord droit
  const y1 = Math.max(...objets.map((o) => o.y + o.h)); // bord bas
  const zx = (largeur - 2 * marge) / Math.max(1, x1 - x0); // zoom pour la largeur
  const zy = (hauteur - 2 * marge) / Math.max(1, y1 - y0); // zoom pour la hauteur
  const zoom = Math.min(1, zx, zy); // jamais plus grand que nature
  return centrerSur((x0 + x1) / 2, (y0 + y1) / 2, zoom, largeur, hauteur); // centré sur l'ensemble
}

// Pas de la grille de fond en pixels d'écran : 40 unités de canevas, ×5 tant que les traits seraient trop serrés (les traits restent alignés).
export function pasDeGrille(zoom: number, base = 40, minimum = 14): number {
  let pas = base * zoom; // pas à l'écran
  while (pas < minimum) pas *= 5; // trop serré : on ne dessine qu'un trait sur cinq
  return pas;
}
