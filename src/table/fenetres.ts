// Géométrie des fenêtres flottantes de la table (façon Fantasy Grounds) : emplacement de départ et bornes. Pur, testé.

export interface Rect { x: number; y: number; w: number; h: number } // position et taille en pixels, dans la zone de la table
export interface Zone { w: number; h: number } // taille de la zone où les fenêtres vivent

export const LARGEUR_MIN = 280; // plus petite largeur
export const HAUTEUR_MIN = 200; // plus petite hauteur
export const BARRE = 36; // hauteur de la barre de titre (toujours attrapable)

// Fenêtre de départ : environ la moitié de la zone, décalée de 28 px par fenêtre déjà ouverte pour qu'on les distingue.
export function rectDepart(deja: number, z: Zone): Rect {
  const w = Math.max(LARGEUR_MIN, Math.min(z.w - 16, Math.round(z.w * 0.5))); // moitié de la largeur
  const h = Math.max(HAUTEUR_MIN, Math.min(z.h - 16, Math.round(z.h * 0.75))); // trois quarts de la hauteur
  return borner({ x: Math.round(z.w * 0.25) + deja * 28, y: 12 + deja * 28, w, h }, z); // décalée et bornée
}

// Garde la fenêtre dans la zone : taille minimale respectée, barre de titre toujours visible (on peut toujours la reprendre).
export function borner(r: Rect, z: Zone): Rect {
  const w = Math.max(LARGEUR_MIN, Math.min(r.w, Math.max(LARGEUR_MIN, z.w))); // largeur dans les limites
  const h = Math.max(HAUTEUR_MIN, Math.min(r.h, Math.max(HAUTEUR_MIN, z.h))); // hauteur dans les limites
  const x = Math.max(-(w - 80), Math.min(r.x, z.w - 80)); // au moins 80 px de large restent visibles
  const y = Math.max(0, Math.min(r.y, z.h - BARRE)); // la barre reste dans la zone
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
}

// Redimensionne par le coin bas-droite de dx, dy (taille minimale respectée).
export function redimensionner(r: Rect, dx: number, dy: number, z: Zone): Rect {
  return borner({ ...r, w: r.w + dx, h: r.h + dy }, z); // même règles
}

// Sur petit écran, une fenêtre prend toute la zone (pas de place pour deux).
export function pleinEcran(z: Zone): boolean {
  return z.w < 700; // seuil téléphone
}
