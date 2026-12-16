// Fonds de la table : « aucun » (la grille de repère) ou une texture libre (CC0, voir public/table/LICENCE.txt). Pur, testé.

export interface Fond {
  id: string; // identifiant gardé dans la table
  nom: string; // nom affiché
  fichier: string; // image dans public/table/ ('' = aucune texture)
}

// Les fonds proposés (le premier est celui de départ).
export const FONDS: readonly Fond[] = [
  { id: 'aucun', nom: 'Sans texture (grille)', fichier: '' },
  { id: 'bureau', nom: 'Bureau en bois sombre (parchemin)', fichier: 'bureau.jpg' },
  { id: 'bois', nom: 'Bois clair', fichier: 'bois.jpg' },
  { id: 'marbre', nom: 'Marbre blanc', fichier: 'marbre.jpg' },
  { id: 'vert', nom: 'Tapis vert', fichier: 'tapis-vert.jpg' },
  { id: 'bleu', nom: 'Tapis bleu', fichier: 'tapis-bleu.jpg' },
];

export const FOND_COTE = 512; // côté de l'image, en pixels (à zoom 100 %)

// Un identifiant de fond sûr (inconnu : « aucun »).
export function fondSur(id: unknown): string {
  return typeof id === 'string' && FONDS.some((f) => f.id === id) ? id : 'aucun'; // connu ou repli
}

// Le fond d'un identifiant.
export function fondDe(id: unknown): Fond {
  return FONDS.find((f) => f.id === fondSur(id)) ?? FONDS[0]; // trouvé
}

// Taille d'une tuile de la texture à l'écran : elle suit le zoom, mais reste dans des limites raisonnables.
export function tailleFond(zoom: number): number {
  return Math.round(Math.min(2048, Math.max(64, FOND_COTE * (Number.isFinite(zoom) ? zoom : 1)))); // pixels
}
