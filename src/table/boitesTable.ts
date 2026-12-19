// Passage entre les objets de la table (cartes, fiches, voyages, feuilles, jetons) et de simples boîtes pour aligner et ranger. Pur, sans DOM.
import { hauteur, LARGEUR_MAX, LARGEUR_MIN, type ObjetCarte } from './objets'; // cartes
import { FICHE_W_MAX, FICHE_W_MIN, borne, hauteurFiche, type ObjetFiche } from './fiches'; // fiches
import type { ObjetVoyage } from './voyages'; // voyages
import { ECHELLE_MAX, ECHELLE_MIN, FEUILLE_H, FEUILLE_L, rectFeuille, type ObjetFeuille } from './feuilles'; // feuilles
import { JETON_W_MAX, JETON_W_MIN, type ObjetJeton } from './jetons'; // jetons
import { COORD_MAX } from './vue'; // limite des coordonnées
import type { Rect4 } from './alignement'; // boîte

export type GenreBoite = 'carte' | 'fiche' | 'voyage' | 'feuille' | 'jeton'; // ce qu'on peut sélectionner

// Une boîte qui sait de quel genre d'objet elle vient.
export interface Boite extends Rect4 { genre: GenreBoite }

// La partie de l'état qui contient les objets sélectionnables.
export interface ObjetsSelectionnables {
  objets: ObjetCarte[]; fiches: ObjetFiche[]; voyages: ObjetVoyage[]; feuilles: ObjetFeuille[]; jetons: ObjetJeton[];
}

// Toutes les boîtes de la table, du fond vers le devant (ordre des z).
export function lireBoites(e: ObjetsSelectionnables): Boite[] {
  const l: (Boite & { z: number })[] = [
    ...e.objets.map((o) => ({ id: o.id, genre: 'carte' as const, x: o.x, y: o.y, w: o.w, h: hauteur(o), z: o.z })),
    ...e.fiches.map((o) => ({ id: o.id, genre: 'fiche' as const, x: o.x, y: o.y, w: o.w, h: hauteurFiche(o), z: o.z })),
    ...e.voyages.map((o) => ({ id: o.id, genre: 'voyage' as const, x: o.x, y: o.y, w: o.w, h: hauteurFiche(o), z: o.z })),
    ...e.feuilles.map((o) => ({ id: o.id, genre: 'feuille' as const, ...rectFeuille(o), z: o.z })),
    ...e.jetons.map((o) => ({ id: o.id, genre: 'jeton' as const, x: o.x, y: o.y, w: o.w, h: o.w, z: o.z })),
  ];
  return l.sort((a, b) => a.z - b.z).map(({ z: _z, ...b }) => b); // sans le z, du fond au devant
}

const pos = (n: number): number => borne(n, -COORD_MAX, COORD_MAX); // coordonnée bornée

// Reporte la place et la taille des boîtes dans les objets (les tailles sont bornées comme partout : une fiche ne devient pas minuscule).
export function ecrireBoites(e: ObjetsSelectionnables, bs: readonly Boite[]): ObjetsSelectionnables {
  const m = new Map(bs.map((b) => [b.id, b])); // id → boîte
  return {
    objets: e.objets.map((o) => { const b = m.get(o.id); return b ? { ...o, x: pos(b.x), y: pos(b.y), w: borne(b.w, LARGEUR_MIN, LARGEUR_MAX) } : o; }),
    fiches: e.fiches.map((o) => { const b = m.get(o.id); return b ? { ...o, x: pos(b.x), y: pos(b.y), w: borne(b.w, FICHE_W_MIN, FICHE_W_MAX) } : o; }),
    voyages: e.voyages.map((o) => { const b = m.get(o.id); return b ? { ...o, x: pos(b.x), y: pos(b.y), w: borne(b.w, FICHE_W_MIN, FICHE_W_MAX) } : o; }),
    feuilles: e.feuilles.map((o) => {
      const b = m.get(o.id); if (!b) return o; // pas touchée
      const base = o.rot % 2 === 0 ? FEUILLE_L : FEUILLE_H; // largeur de la page vue (1 = taille de base)
      return { ...o, x: pos(b.x), y: pos(b.y), echelle: borne(b.w / base, ECHELLE_MIN, ECHELLE_MAX) }; // la taille d'une feuille est une échelle
    }),
    jetons: e.jetons.map((o) => { const b = m.get(o.id); return b ? { ...o, x: pos(b.x), y: pos(b.y), w: borne(b.w, JETON_W_MIN, JETON_W_MAX) } : o; }),
  };
}
