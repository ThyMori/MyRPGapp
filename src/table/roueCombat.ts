// « Roue de combat » : où se tient chaque combattant sur le schéma (adversaires en haut, Héros par position, volées et arrière en bas). Pur, sans DOM.
// Le schéma s'inspire de la roue de combat de L'Anneau Unique ; seuls des positions de points sont calculées ici, rien n'est recopié.
import type { Combat, Combattant, Position } from './combat';

export const ROUE_L = 440; // largeur du dessin (unités du schéma)
export const ROUE_H = 380; // hauteur du dessin
export const CENTRE = { x: 220, y: 205 }; // centre du cercle des Héros
export const RAYON = 90; // rayon du cercle
export const RAYON_ANNEAU = 115; // rayon extérieur du « terrain cédé »
// Angle (degrés, sens trigonométrique, 0 = droite, 90 = haut) du milieu de chaque secteur de mêlée.
export const ANGLE_SECTEUR: Record<Exclude<Position, 'arriere' | 'escarmouche'>, number> = { avancee: 150, defensive: 30, exposee: 270 };

export interface PointRoue { id: string; x: number; y: number }

const polaire = (angle: number, rayon: number): { x: number; y: number } => ({ x: CENTRE.x + rayon * Math.cos((angle * Math.PI) / 180), y: CENTRE.y - rayon * Math.sin((angle * Math.PI) / 180) });

// Répartit n éléments : indice i sur n, autour de 0, par pas `pas` (centré).
const decale = (i: number, n: number, pas: number): number => (i - (n - 1) / 2) * pas;

// Les points de tous les combattants. Aux volées initiales, tout le monde est dans la zone « volées » (Héros en bas, adversaires en haut).
export function placerRoue(c: Combat): PointRoue[] {
  const res: PointRoue[] = [];
  const advs = c.combattants.filter((x) => x.genre === 'adversaire');
  const heros = c.combattants.filter((x) => x.genre === 'pj');
  // Adversaires : sur deux rangées en haut, en arc doux.
  const parRangee = 5;
  advs.forEach((x, i) => {
    const rang = Math.floor(i / parRangee), dansRang = Math.min(parRangee, advs.length - rang * parRangee), col = i % parRangee;
    const dx = decale(col, dansRang, 62), x0 = CENTRE.x + dx;
    res.push({ id: x.id, x: x0, y: 58 + rang * 44 + Math.abs(dx) * 0.08 });
  });
  const dans = (liste: Combattant[], f: (x: Combattant, i: number, n: number) => { x: number; y: number }): void => liste.forEach((x, i) => res.push({ id: x.id, ...f(x, i, liste.length) }));
  if (c.round === 0) { // volées : les Héros sont en bas, au centre
    dans(heros, (_x, i, n) => ({ x: CENTRE.x + decale(i, n, 44), y: 345 }));
    return res;
  }
  for (const pos of ['avancee', 'exposee', 'defensive'] as const) {
    dans(heros.filter((h) => h.position === pos), (_x, i, n) => { const anneau = Math.floor(i / 3), restant = Math.min(3, n - anneau * 3); return polaire(ANGLE_SECTEUR[pos] + decale(i % 3, restant, 30), 48 + anneau * 24); });
  }
  const arriere = heros.filter((h) => h.position === 'arriere' || h.position === 'escarmouche');
  dans(arriere, (_x, i) => ({ x: i % 2 === 0 ? 56 + Math.floor(i / 2) * 36 : ROUE_L - 56 - Math.floor(i / 2) * 36, y: 335 }));
  return res;
}

// Les traits à tracer : les engagements (une fois par paire) et les attaques (flèches, du plus au moins précis).
export interface TraitRoue { de: string; vers: string; genre: 'engagement' | 'attaque'; faite?: boolean }
export function traitsRoue(c: Combat): TraitRoue[] {
  const traits: TraitRoue[] = [];
  const attaques = new Set<string>();
  for (const x of c.combattants) x.attaques.forEach((a) => { if (a.cible !== null && !x.hors) { traits.push({ de: x.id, vers: a.cible, genre: 'attaque', faite: a.faite }); attaques.add(`${x.id}>${a.cible}`); } });
  const vus = new Set<string>();
  for (const x of c.combattants) for (const e of x.engages) {
    const cle = [x.id, e].sort().join('|'); if (vus.has(cle)) continue; vus.add(cle);
    traits.unshift({ de: x.id, vers: e, genre: 'engagement' });
  }
  return traits;
}
