// Liste des jeux. Chaque jeu a sa teinte (0 à 360), ses écrans et son écran d'accueil.
import type { ScreenId } from './state/settings'; // identifiants des écrans

export interface Game {
  id: string; // identifiant interne
  name: string; // nom affiché
  hue: number; // teinte de l'interface
  screens: ScreenId[]; // écrans de ce jeu
  home: ScreenId; // écran d'accueil du jeu
}

export const GAMES: Game[] = [
  { id: 'tor', name: "L'Anneau Unique", hue: 38, screens: ['roller', 'characters'], home: 'roller' }, // The One Ring : or patiné
  { id: 'generique', name: 'Générique', hue: 215, screens: ['lonelog', 'oracles', 'perso', 'table', 'fiche', 'carte', 'archive'], home: 'lonelog' }, // jeu de rôle générique (BRP) : carnets Lonelog, oracles, fiches, table, carte, archive ; thème gris neutre
];

// Le jeu auquel appartient un écran (le premier jeu si l'écran est inconnu).
export function gameOfScreen(id: string): Game {
  return GAMES.find((g) => g.screens.includes(id as ScreenId)) ?? GAMES[0]; // jeu trouvé, sinon repli
}
