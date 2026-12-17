// Couleur propre à chaque personnage (jeton, médaillon, locuteur du chat). Pur, sans DOM, testé.
// La teinte (0 à 359, cercle des couleurs) est choisie pour être la plus éloignée de celles déjà prises.

// Couleurs au choix pour le changer à la main : nom et teinte.
export const COULEURS_PERSO: { nom: string; teinte: number }[] = [
  { nom: 'Rouge', teinte: 355 }, { nom: 'Orange', teinte: 28 }, { nom: 'Jaune', teinte: 50 }, { nom: 'Vert', teinte: 130 },
  { nom: 'Turquoise', teinte: 175 }, { nom: 'Bleu', teinte: 215 }, { nom: 'Violet', teinte: 270 }, { nom: 'Rose', teinte: 325 },
];

// Écart entre deux teintes sur le cercle (0 à 180).
export function ecartTeinte(a: number, b: number): number {
  const d = Math.abs(((a - b) % 360 + 360) % 360); // écart brut
  return Math.min(d, 360 - d); // le plus court chemin
}

// La teinte la plus éloignée de toutes celles déjà utilisées (pas de 5°). Rien d'utilisé : un vert franc.
export function teinteSuivante(utilisees: readonly (number | null | undefined)[]): number {
  const prises = utilisees.filter((t): t is number => typeof t === 'number' && Number.isFinite(t)); // teintes valides
  if (prises.length === 0) return 130; // première
  let meilleure = 0; let ecartMax = -1; // meilleur candidat
  for (let t = 0; t < 360; t += 5) {
    const ecart = Math.min(...prises.map((p) => ecartTeinte(t, p))); // distance à la plus proche
    if (ecart > ecartMax) { ecartMax = ecart; meilleure = t; } // plus loin : retenu (à égalité, la plus petite)
  }
  return meilleure;
}
