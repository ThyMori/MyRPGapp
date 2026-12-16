// Vues qui cadrent un ou plusieurs rectangles du canevas. Pures, testées.
import { ZOOM_MAX, ZOOM_MIN, borner, vueDepart, type Vue } from './vue'; // vue et bornes

export interface Rect { x: number; y: number; w: number; h: number } // rectangle du canevas

// La boîte qui contient tous les rectangles (null s'il n'y en a pas).
export function boiteDe(rects: readonly Rect[]): Rect | null {
  if (rects.length === 0) return null; // rien
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; // bornes
  for (const r of rects) { x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y); x1 = Math.max(x1, r.x + r.w); y1 = Math.max(y1, r.y + r.h); } // agrandit
  return { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) }; // jamais de taille nulle
}

// Vue qui montre le rectangle en grand, centré (largeur, hauteur : taille de la table en pixels ; marge : part libre de chaque côté).
export function vueSur(r: Rect, largeur: number, hauteur: number, marge = 0.04): Vue {
  if (!(largeur > 0) || !(hauteur > 0)) return vueDepart(); // table sans taille : neutre
  const zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.min((largeur * (1 - 2 * marge)) / Math.max(1, r.w), (hauteur * (1 - 2 * marge)) / Math.max(1, r.h)))); // tout rentre
  return borner({ zoom, tx: largeur / 2 - (r.x + r.w / 2) * zoom, ty: hauteur / 2 - (r.y + r.h / 2) * zoom }); // centré
}
