// Décide quoi faire quand on appuie sur « Retour » du téléphone. Fonction pure (testable).
// Principe : fermer d'abord ce qui est ouvert, puis remonter d'un niveau, puis demander confirmation avant de quitter.

// Ce que l'app sait de son état au moment de l'appui.
export interface BackContext {
  omenOpen: boolean; // une scène de présage (Œil, rune) est affichée
  dialogOpen: boolean; // une fenêtre de dialogue est ouverte
  menuOpen: boolean; // un menu (⋮ ou roue crantée) est ouvert
  drawerOpen: boolean; // le tiroir latéral est ouvert (téléphone)
  characterOpen: boolean; // une fiche de personnage est ouverte dans l'éditeur
  brpOpen: boolean; // une fiche BRP est ouverte dans l'éditeur
  oracleOpen: boolean; // un oracle est ouvert (écran de tirage)
  lonelogOpen: boolean; // un carnet Lonelog est ouvert dans l'éditeur
  archiveOpen: boolean; // un fichier de l'archive est ouvert en lecture
  returnTo: string | null; // écran d'où l'on vient (ex. la fiche, après avoir touché une compétence)
  screen: string; // écran affiché
  homeScreen: string; // écran d'accueil
  exitArmed: boolean; // un premier « Retour » vient d'avertir que le suivant quittera l'app
}

// Les actions possibles.
export type BackAction = 'close-omen' | 'close-dialog' | 'close-menu' | 'close-drawer' | 'close-character' | 'close-archive' | 'close-brp' | 'close-lonelog' | 'close-oracle' | 'return-to-origin' | 'go-home' | 'arm-exit' | 'exit';

// Choisit l'action, dans l'ordre de priorité.
export function decideBack(c: BackContext): BackAction {
  if (c.omenOpen) return 'close-omen'; // 0. la scène de présage, qui couvre tout l'écran
  if (c.dialogOpen) return 'close-dialog'; // 1. la fenêtre ouverte
  if (c.menuOpen) return 'close-menu'; // 2. le menu ouvert
  if (c.drawerOpen) return 'close-drawer'; // 3. le tiroir ouvert
  if (c.screen === 'characters' && c.characterOpen) return 'close-character'; // 3b. la fiche ouverte : retour à la liste
  if (c.screen === 'fiche' && c.brpOpen) return 'close-brp'; // 3b''. la fiche BRP ouverte : retour à la liste
  if (c.screen === 'oracles' && c.oracleOpen) return 'close-oracle'; // 3b''''. l'oracle ouvert : retour à la liste
  if (c.screen === 'lonelog' && c.lonelogOpen) return 'close-lonelog'; // 3b'''. le carnet ouvert : retour à la liste
  if (c.screen === 'archive' && c.archiveOpen) return 'close-archive'; // 3b'. le fichier de l'archive ouvert : retour à la liste
  if (c.returnTo && c.returnTo !== c.screen) return 'return-to-origin'; // 3c. retour à l'écran d'origine (la fiche)
  if (c.screen !== c.homeScreen) return 'go-home'; // 4. retour à l'écran d'accueil
  return c.exitArmed ? 'exit' : 'arm-exit'; // 5. quitter, mais seulement au deuxième appui
}
