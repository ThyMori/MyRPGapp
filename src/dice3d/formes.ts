// Forme de chaque dé de la table : faces, valeur écrite sur chaque face, taille, dureté des angles. Pur (testé) : la scène 3D ne fait que lire.
import type { Forme } from '../table/des'; // formes de la table
import { CUBE_VALUES, cubeFaces, dodecaFaces, icosaFaces, octaFaces, tetraFaces, trapezoFaces, trapezoValues, valeursAnneau, valeursOpposees, type FaceInfo } from './faces'; // faces

// Description d'une forme de dé.
export interface FormeDe {
  faces: () => FaceInfo[]; // les faces
  valeurs: (faces: FaceInfo[]) => number[]; // valeur écrite sur chaque face (d4 : numéro de la face, la lecture se fait au sommet)
  echelle: number; // échelle du dé dans la scène
  arrondi: number; // dureté des angles (plus petit = plus arrondi)
  etiquette: number; // côté de l'étiquette gravée
  triangle: boolean; // faces triangulaires (chiffre un peu descendu)
  sommets: boolean; // d4 : le résultat se lit au sommet du haut
}

export const FORMES: Record<Forme, FormeDe> = {
  d2: { faces: cubeFaces, valeurs: () => [1, 2, 1, 2, 1, 2], echelle: 1.2, arrondi: 12, etiquette: 0.96, triangle: false, sommets: false }, // cube marqué 1 et 2
  d4: { faces: tetraFaces, valeurs: (f) => f.map((_, i) => i + 1), echelle: 1.3, arrondi: 22, etiquette: 1.9, triangle: true, sommets: true },
  d6: { faces: cubeFaces, valeurs: () => CUBE_VALUES, echelle: 1.5, arrondi: 12, etiquette: 0.96, triangle: false, sommets: false },
  d6s: { faces: cubeFaces, valeurs: () => CUBE_VALUES, echelle: 1.5, arrondi: 12, etiquette: 0.96, triangle: false, sommets: false },
  d8: { faces: octaFaces, valeurs: valeursOpposees, echelle: 1.3, arrondi: 16, etiquette: 0.85, triangle: true, sommets: false },
  d10: { faces: trapezoFaces, valeurs: trapezoValues, echelle: 1.45, arrondi: 16, etiquette: 0.62, triangle: false, sommets: false },
  dizaines: { faces: trapezoFaces, valeurs: trapezoValues, echelle: 1.45, arrondi: 16, etiquette: 0.62, triangle: false, sommets: false },
  unites: { faces: trapezoFaces, valeurs: trapezoValues, echelle: 1.45, arrondi: 16, etiquette: 0.62, triangle: false, sommets: false },
  d12: { faces: dodecaFaces, valeurs: valeursOpposees, echelle: 1, arrondi: 18, etiquette: 0.98, triangle: false, sommets: false },
  d12a: { faces: dodecaFaces, valeurs: valeursAnneau, echelle: 1, arrondi: 18, etiquette: 0.98, triangle: false, sommets: false },
  d20: { faces: icosaFaces, valeurs: valeursOpposees, echelle: 1.25, arrondi: 20, etiquette: 0.7, triangle: true, sommets: false },
};

// Valeur à chercher sur le dé pour un dé physique de la table (`face` comme dans DePhysique) : le d10 s'écrit 0 à 9 (le 10 s'écrit 0).
export function valeurCherchee(forme: Forme, face: number): number {
  if (forme === 'd10') return face % 10;
  return face;
}

// Indice de la face qui porte la valeur demandée (0 si introuvable).
export function indiceFace(forme: Forme, valeurs: readonly number[], face: number): number {
  const v = valeurCherchee(forme, face);
  const i = valeurs.indexOf(v);
  return i < 0 ? 0 : i;
}

// Ce qu'on grave sur une face.
export interface Gravure { texte?: string; glyphe?: 'eye' | 'gandalf' | 'rune'; petiteRune?: boolean; souligne: boolean }
export function gravure(forme: Forme, valeur: number): Gravure {
  if (forme === 'd12a' && valeur === 11) return { glyphe: 'eye', souligne: false };
  if (forme === 'd12a' && valeur === 12) return { glyphe: 'gandalf', souligne: false };
  if (forme === 'dizaines') return { texte: valeur === 0 ? '00' : `${valeur * 10}`, souligne: valeur === 6 || valeur === 9 };
  if (forme === 'd6s' && valeur === 6) return { texte: '6', petiteRune: true, souligne: false };
  const souligne = (forme === 'd12' || forme === 'd12a' || forme === 'd10' || forme === 'unites' || forme === 'd8' || forme === 'd20') && (valeur === 6 || valeur === 9);
  return { texte: String(valeur), souligne };
}
