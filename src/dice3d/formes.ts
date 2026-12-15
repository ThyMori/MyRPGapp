// Forme de chaque type de dé : faces, valeurs écrites dessus, taille, dureté des angles. Fonctions pures (testées) : la scène 3D ne fait que les lire.
import type { FeatFace } from '../rules/tor'; // faces du dé du Destin
import { CUBE_VALUES, cubeFaces, dodecaFaces, featValuesForFaces, icosaFaces, octaFaces, tetraFaces, trapezoFaces, trapezoValues, valeursOpposees, type FaceInfo } from './faces'; // faces
import type { DieKind } from './layout'; // types de dés

// Description d'une forme de dé.
export interface Forme {
  faces: () => FaceInfo[]; // les faces
  valeurs: (faces: FaceInfo[]) => FeatFace[]; // valeur écrite sur chaque face (d4 : numéro de la face, la lecture se fait au sommet)
  echelle: number; // échelle du dé dans la scène
  arrondi: number; // dureté des angles (plus petit = plus arrondi)
  etiquette: number; // côté de l'étiquette gravée
  triangle: boolean; // faces triangulaires (chiffre plus petit, un peu descendu)
  sommets: boolean; // d4 : le résultat se lit au sommet du haut
}

export const FORMES: Record<DieKind, Forme> = {
  feat: { faces: dodecaFaces, valeurs: featValuesForFaces, echelle: 1, arrondi: 18, etiquette: 0.98, triangle: false, sommets: false }, // d12 du Destin
  success: { faces: cubeFaces, valeurs: () => CUBE_VALUES, echelle: 1.5, arrondi: 12, etiquette: 0.96, triangle: false, sommets: false }, // d6 à symbole sur le 6
  tens: { faces: trapezoFaces, valeurs: trapezoValues, echelle: 1.45, arrondi: 16, etiquette: 0.62, triangle: false, sommets: false }, // d10 des dizaines
  units: { faces: trapezoFaces, valeurs: trapezoValues, echelle: 1.45, arrondi: 16, etiquette: 0.62, triangle: false, sommets: false }, // d10 des unités (ou d10 seul)
  d2: { faces: cubeFaces, valeurs: () => [1, 2, 1, 2, 1, 2], echelle: 1.2, arrondi: 12, etiquette: 0.96, triangle: false, sommets: false }, // d2 : un cube marqué 1 et 2 (faces opposées différentes)
  d4: { faces: tetraFaces, valeurs: (f) => f.map((_, i) => i), echelle: 1.3, arrondi: 22, etiquette: 1.9, triangle: true, sommets: true }, // d4
  d6: { faces: cubeFaces, valeurs: () => CUBE_VALUES, echelle: 1.5, arrondi: 12, etiquette: 0.96, triangle: false, sommets: false }, // d6 ordinaire
  d8: { faces: octaFaces, valeurs: valeursOpposees, echelle: 1.3, arrondi: 16, etiquette: 0.85, triangle: true, sommets: false }, // d8
  d12: { faces: dodecaFaces, valeurs: valeursOpposees, echelle: 1, arrondi: 18, etiquette: 0.98, triangle: false, sommets: false }, // d12 ordinaire (1 à 12)
  d20: { faces: icosaFaces, valeurs: valeursOpposees, echelle: 1.25, arrondi: 20, etiquette: 0.7, triangle: true, sommets: false }, // d20
};
