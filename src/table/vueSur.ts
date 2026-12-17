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

// Part minimale de la surface de la table qu'une fiche doit prendre à l'écran pour être utilisable.
export const SURFACE_UTILE = 0.75;

// Part de la table qu'un élément doit remplir dans UN sens pour compter comme « cadré en plein écran » sur un écran en paysage.
export const REMPLIT = 0.97;

// L'élément est-il utilisable à l'écran ? Oui si sa surface (rectangle du canevas × zoom²) atteint la part voulue de celle de la table ;
// ou, sur un écran en paysage, s'il remplit la table dans un sens (cadré en entier : c'est le plus grand qui tienne sans déborder).
export function assezGrand(r: { w: number; h: number }, zoom: number, largeur: number, hauteur: number, part = SURFACE_UTILE): boolean {
  if (![r.w, r.h, zoom, largeur, hauteur].every(Number.isFinite) || !(largeur > 0) || !(hauteur > 0)) return false;
  if (largeur > hauteur && (r.w * zoom >= REMPLIT * largeur || r.h * zoom >= REMPLIT * hauteur)) return true; // paysage : cadré en plein écran
  return r.w * zoom * (r.h * zoom) >= part * largeur * hauteur;
}

// Vue qui montre le rectangle EN ENTIER, le plus grand possible, sans rien déborder, centré dans la partie libre [cache, largeur].
export function vueAjuster(r: Rect, largeur: number, hauteur: number, cache = 0): Vue {
  if (!(largeur > 0) || !(hauteur > 0)) return vueDepart();
  const libre = Math.max(1, Math.min(largeur, largeur - cache));
  const zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.min(libre / Math.max(1, r.w), hauteur / Math.max(1, r.h)) * 0.999)); // 0,999 : marge contre les arrondis
  return borner({ zoom, tx: cache + libre / 2 - (r.x + r.w / 2) * zoom, ty: hauteur / 2 - (r.y + r.h / 2) * zoom });
}

// Cadrage d'un double-clic : en paysage l'élément remplit l'écran sans déborder ; sur un écran en portrait (téléphone) il le couvre, quitte à déborder (les fiches restent utilisables).
export function vueCadrage(r: Rect, largeur: number, hauteur: number, cache = 0): Vue {
  return largeur > hauteur ? vueAjuster(r, largeur, hauteur, cache) : vueCouvrir(r, largeur, hauteur, cache);
}

// Vue qui « couvre » la table avec le rectangle (zoom assez fort pour qu'il remplisse la table dans les deux sens : sa surface à l'écran est donc au moins celle de la table), centré dans la partie libre [cache, largeur] (le volet peut en cacher le début).
export function vueCouvrir(r: Rect, largeur: number, hauteur: number, cache = 0): Vue {
  if (!(largeur > 0) || !(hauteur > 0)) return vueDepart();
  const zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.max(largeur / Math.max(1, r.w), hauteur / Math.max(1, r.h)) * 1.001)); // 1,001 : marge contre les arrondis
  const libre = Math.max(0, Math.min(largeur, largeur - cache));
  return borner({ zoom, tx: cache + libre / 2 - (r.x + r.w / 2) * zoom, ty: hauteur / 2 - (r.y + r.h / 2) * zoom });
}
