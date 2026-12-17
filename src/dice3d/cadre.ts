// Cadre d'un jet : le rectangle (repère du canevas, relatif au centre du jet) qu'occupe l'image 3D. Pur, testé.
import type { PoseDe } from '../table/jets'; // places des dés

export interface Cadre { x: number; y: number; w: number; h: number }

// Cadre des dés posés : chaque dé tient dans un carré de 1,2 × taille, plus de la place pour l'ombre et la hauteur apparente.
export function cadreRepos(poses: readonly PoseDe[], taille: number): Cadre {
  const m = taille * 0.85; // un demi-dé, son ombre et sa hauteur
  if (poses.length === 0) return { x: -m, y: -m, w: 2 * m, h: 2 * m };
  const xs = poses.map((p) => p.dx), ys = poses.map((p) => p.dy);
  const x0 = Math.min(...xs) - m, x1 = Math.max(...xs) + m, y0 = Math.min(...ys) - m * 1.15, y1 = Math.max(...ys) + m;
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

// Cadre du roulé : le cadre posé élargi pour que les dés arrivent d'en dehors.
export function cadreRoule(repos: Cadre, taille: number): Cadre {
  const e = taille * 3.2;
  return { x: repos.x - e, y: repos.y - e, w: repos.w + 2 * e, h: repos.h + 2 * e };
}

// Pixels par unité du canevas : la netteté voulue, bornée pour que l'image ne dépasse pas `maxi` pixels de côté (téléphone).
export function pixelsParUnite(zoom: number, densite: number, cadre: Cadre, maxi = 1400): number {
  const voulu = Math.max(2, (Number.isFinite(zoom) && zoom > 0 ? zoom : 1) * (Number.isFinite(densite) && densite > 0 ? densite : 1));
  return Math.max(0.1, Math.min(voulu, 4, maxi / Math.max(cadre.w, cadre.h, 1)));
}
