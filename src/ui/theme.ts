// Thème du jeu : la teinte (--h) colore l'interface ; l'attribut data-game permet à un jeu de redéfinir ses couleurs et ses polices
// (voir tokens.css). Aussi la barre du navigateur et les dés.
import { readCss } from '../dice3d/colors'; // lecture d'une variable CSS
import type { Game } from '../games'; // type d'un jeu

// Applique le thème d'un jeu.
export function applyGameTheme(game: Game): void {
  document.documentElement.style.setProperty('--h', String(game.hue)); // change la teinte de toute l'interface
  document.documentElement.dataset.game = game.id; // permet les réglages propres au jeu
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', readCss('--bg')); // aligne la barre du navigateur sur le fond
}
