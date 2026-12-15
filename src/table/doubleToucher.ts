// Détection d'un double clic ou double toucher à partir de deux appuis (le dblclick du navigateur est détourné par la capture du pointeur).
export interface Appui { t: number; x: number; y: number; id: string | null } // instant (ms), position écran, objet visé

export const DOUBLE_MS = 380; // délai maximal entre deux appuis
export const DOUBLE_PX = 24; // écart maximal entre deux appuis

// Le second appui complète-t-il un double toucher sur le même objet ?
export function estDoubleToucher(avant: Appui | null, apres: Appui): boolean {
  if (!avant || avant.id === null || avant.id !== apres.id) return false; // pas le même objet
  if (apres.t - avant.t > DOUBLE_MS || apres.t < avant.t) return false; // trop lent
  return Math.hypot(apres.x - avant.x, apres.y - avant.y) <= DOUBLE_PX; // assez près
}
