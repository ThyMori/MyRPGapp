// Brouillard de guerre : ce qu'on n'a jamais vu est inconnu ; ce qu'on a vu s'assombrit avec le temps de jeu (le lieu a pu changer).
// Fonctions pures. Les temps sont en millisecondes de TEMPS DE JEU (pas le temps réel).
import { disqueDe, type Cell } from '../monde/grille'; // grille mondiale

export const JOUR_MS = 86_400_000; // un jour de jeu en millisecondes
export const ASSOMBRI_MAX = 0.78; // assombrissement maximal d'une case vue il y a très longtemps (0 = clair, 1 = noir)
export const RAYON_VUE = 1; // distance à laquelle le personnage voit (en cases)

// Assombrissement (0 à ASSOMBRI_MAX) d'une case vue pour la dernière fois il y a `ageMs` millisecondes.
// Rapide d'abord : quelques heures suffisent pour un premier voile, puis de plus en plus lent (un an ≈ presque le maximum).
export function assombrissement(ageMs: number): number {
  if (!(ageMs > 0)) return 0; // vue à l'instant (ou dans le futur) : claire
  const jours = ageMs / JOUR_MS; // âge en jours
  return ASSOMBRI_MAX * (1 - 1 / (1 + Math.log2(1 + jours * 4) / 3)); // courbe lente, toujours croissante, plafonnée
}

// Les cases vues, avec le temps de jeu de leur dernière vue.
export type Vus = Record<string, number>;

// Marque comme vues toutes les cases autour de `centre`, au temps `maintenant`. Rend un nouveau tableau.
export function voir(vus: Vus, centre: Cell, maintenant: number, rayon = RAYON_VUE): Vus {
  const suite: Vus = { ...vus }; // copie
  for (const h of disqueDe(centre, rayon)) suite[h] = maintenant; // dernière vue = maintenant
  return suite;
}

// Une case est-elle connue ?
export function connue(vus: Vus, h: Cell): boolean {
  return h in vus; // vue au moins une fois
}

// Assombrissement d'une case à l'instant `maintenant` (1 = inconnue).
export function voile(vus: Vus, h: Cell, maintenant: number): number {
  const t = vus[h]; // dernière vue
  return t === undefined ? 1 : assombrissement(maintenant - t); // inconnue : noire ; sinon selon l'âge
}
