// Sélection multiple sur la table : choix d'objets, rectangle de sélection, déplacement et agrandissement du groupe. Pur, sans DOM.
import { englobante, type Rect4 } from './alignement'; // rectangles

// Rectangle formé par deux points (dans n'importe quel sens).
export function rectEntre(a: { x: number; y: number }, b: { x: number; y: number }): { x: number; y: number; w: number; h: number } {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) }; // coin haut gauche et taille
}

// Les boîtes ENTIÈREMENT dans le rectangle (une grande carte sous les autres n'est donc pas prise à chaque fois).
export function dansRect(bs: readonly Rect4[], r: { x: number; y: number; w: number; h: number }): string[] {
  return bs.filter((b) => b.x >= r.x && b.y >= r.y && b.x + b.w <= r.x + r.w && b.y + b.h <= r.y + r.h).map((b) => b.id); // contenues
}

// Ajoute l'identifiant s'il manque, le retire s'il y est (Maj-clic ou toucher).
export function basculer(sel: readonly string[], id: string): string[] {
  return sel.includes(id) ? sel.filter((s) => s !== id) : [...sel, id]; // l'un ou l'autre
}

// Réunit deux listes sans doublon.
export function ajouter(sel: readonly string[], ids: readonly string[]): string[] {
  return [...new Set([...sel, ...ids])]; // sans doublon
}

// Ne garde de la sélection que les objets qui existent encore.
export function garderExistants(sel: readonly string[], bs: readonly Rect4[]): string[] {
  const ids = new Set(bs.map((b) => b.id)); // objets présents
  return sel.filter((s) => ids.has(s)); // sans les disparus
}

// Les boîtes de la sélection (dans l'ordre de la table).
export function choisies<T extends Rect4>(bs: readonly T[], sel: readonly string[]): T[] {
  const s = new Set(sel); // pour chercher vite
  return bs.filter((b) => s.has(b.id)); // celles du choix
}

// Déplace tout le groupe de (dx, dy).
export function deplacerGroupe<T extends Rect4>(bs: readonly T[], dx: number, dy: number): T[] {
  const ok = Number.isFinite(dx) && Number.isFinite(dy); // décalage sûr
  return bs.map((b) => (ok ? { ...b, x: b.x + dx, y: b.y + dy } : { ...b })); // décalées
}

// Agrandit ou réduit tout le groupe d'un facteur autour de son coin haut gauche (positions et tailles).
export function echellerGroupe<T extends Rect4>(bs: readonly T[], facteur: number): T[] {
  const g = englobante(bs); // le groupe
  if (!g) return []; // rien
  const f = Number.isFinite(facteur) && facteur > 0 ? facteur : 1; // facteur sûr
  return bs.map((b) => ({ ...b, x: g.x + (b.x - g.x) * f, y: g.y + (b.y - g.y) * f, w: b.w * f, h: b.h * f })); // tout suit
}
