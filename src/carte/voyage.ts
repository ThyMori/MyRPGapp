// Règle de voyage : un trajet tracé sur la carte est découpé en étapes de même difficulté, avec un jet par étape. Fonctions pures.
import type { Issue } from '../brp/derive'; // issue d'un jet
import { COUT_DEPLACEMENT_MS } from './etat'; // temps de base d'une case
import type { Cell } from '../monde/grille'; // case

export type Difficulte = 0 | 1 | 2 | 3; // facile, moyen, difficile, très difficile
export const NOMS_DIFFICULTE = ['facile', 'moyen', 'difficile', 'très difficile'] as const; // noms affichés
export const MULT_TEMPS = [1, 1.5, 2, 3] as const; // le temps d'une case est multiplié selon la difficulté
export const MALUS_TERRAIN = [0, 10, 25, 40] as const; // points retirés à la chance du jet
export const MAX_CASES = 12; // longueur maximale d'un trajet tracé

// Une étape : des cases qui se suivent avec la même difficulté.
export interface Etape {
  cases: Cell[]; // cases traversées, dans l'ordre
  diff: Difficulte; // difficulté commune
}

// Difficulté d'une case d'après le dénivelé en mètres entre les centres de deux cases voisines (positif = on monte). Une descente compte pour moitié. Inconnu = facile.
export function difficulteDeDenivele(denivele: number | null): Difficulte {
  if (denivele === null || !Number.isFinite(denivele)) return 0; // relief indisponible : on ne pénalise pas
  const d = denivele >= 0 ? denivele : -denivele / 2; // monter coûte plus que descendre
  if (d < 20) return 0; // quasi plat (sur environ 0,9 km de centre à centre)
  if (d < 60) return 1; // pente douce
  if (d < 120) return 2; // forte pente
  return 3; // très raide
}

// Découpe un trajet en étapes : on change d'étape quand la difficulté change.
export function regrouper(cases: Cell[], diffs: Difficulte[]): Etape[] {
  const etapes: Etape[] = []; // résultat
  cases.forEach((h, i) => {
    const d = diffs[i] ?? 0; // difficulté de cette case
    const der = etapes[etapes.length - 1]; // dernière étape
    if (der && der.diff === d) der.cases.push(h); // même difficulté : on prolonge
    else etapes.push({ cases: [h], diff: d }); // sinon nouvelle étape
  });
  return etapes;
}

// Malus selon le moment de la journée : marcher de nuit est plus dur.
export function malusPeriode(p: 'Nuit' | 'Aube' | 'Jour' | 'Crépuscule'): number {
  if (p === 'Nuit') return 20; // noir complet
  if (p === 'Jour') return 0; // pleine lumière
  return 10; // aube et crépuscule : lumière faible
}

// Chance du jet d'une étape : la meilleure de CON×5 (endurance) et Orientation, moins les malus (jamais négative).
export function chanceEtape(con: number, orientation: number, diff: Difficulte, p: 'Nuit' | 'Aube' | 'Jour' | 'Crépuscule'): number {
  const base = Math.max(con * 5, orientation); // endurance ou sens de l'orientation
  return Math.max(0, base - MALUS_TERRAIN[diff] - malusPeriode(p)); // malus de terrain et de lumière
}

// Ce que donne l'issue du jet pour une étape.
export interface Suite {
  facteur: number; // multiplicateur du temps de l'étape
  egare: boolean; // vrai : le personnage s'égare et le trajet s'arrête après la première case
}

// Effet d'une issue : bien joué = plus vite, raté = plus lent, maladresse = égaré.
export function suiteDe(i: Issue): Suite {
  if (i === 'critique' || i === 'special') return { facteur: 0.75, egare: false }; // un quart de temps gagné
  if (i === 'reussite') return { facteur: 1, egare: false }; // normal
  if (i === 'echec') return { facteur: 1.5, egare: false }; // moitié plus long
  return { facteur: 2, egare: true }; // maladresse : deux fois plus long et égaré
}

// Temps de jeu d'une étape (en ms) pour un nombre de cases donné.
export function tempsEtape(nbCases: number, diff: Difficulte, facteur: number): number {
  return Math.round(nbCases * COUT_DEPLACEMENT_MS * MULT_TEMPS[diff] * facteur); // cases × 20 min × difficulté × issue
}

// Estimation avant le départ (si tout se passe normalement).
export function tempsEstime(etapes: Etape[]): number {
  return etapes.reduce((t, e) => t + tempsEtape(e.cases.length, e.diff, 1), 0); // somme des étapes
}
