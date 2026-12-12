// Aides à la saisie : quel type proposer après une ligne, et reconnaître un symbole tapé au début d'une ligne.
import type { LigneType } from './model'; // types

// Le type de la ligne suivante, quand on appuie sur Entrée (le cycle naturel du jeu : @ → d: → -> → =>).
const SUITE: Record<LigneType, LigneType> = {
  session: 'scene', scene: 'action', flashback: 'action', montage: 'action', parallele: 'action', // une structure est suivie d'une action
  action: 'jet', question: 'resultat', jet: 'consequence', resultat: 'consequence', consequence: 'action', // les cinq symboles de base
  pnj: 'action', lieu: 'action', evenement: 'action', intrigue: 'action', pj: 'action', reference: 'action', // un suivi est suivi d'une action
  horloge: 'action', piste: 'action', compteur: 'action', // une progression aussi
  table: 'consequence', generateur: 'consequence', // un tirage appelle sa conséquence
  prose: 'prose', dialogue: 'dialogue', bloc: 'prose', meta: 'action', // le récit continue, la note rend la main
};

// Type conseillé pour la ligne qui suit une ligne de ce type.
export function typeSuivant(type: LigneType): LigneType {
  return SUITE[type]; // lu dans le tableau
}

// Les symboles reconnus quand on les tape au début d'une ligne.
const SYMBOLES: [RegExp, LigneType][] = [
  [/^@\s/, 'action'],
  [/^\?\s/, 'question'],
  [/^d:\s/i, 'jet'],
  [/^->\s/, 'resultat'],
  [/^=>\s/, 'consequence'],
  [/^tbl:\s/i, 'table'],
  [/^gen:\s/i, 'generateur'],
];

// Si le texte commence par un symbole suivi d'une espace, rend le type correspondant et le texte sans le symbole.
export function reconnaitreSymbole(texte: string): { type: LigneType; texte: string } | null {
  for (const [motif, type] of SYMBOLES) {
    const m = motif.exec(texte); // le texte commence-t-il par ce symbole ?
    if (m) return { type, texte: texte.slice(m[0].length) }; // oui : on retire le symbole
  }
  return null; // aucun symbole
}
