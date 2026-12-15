// Point d'entrée de l'app : charge les styles et les polices, puis démarre chaque morceau de l'interface.
import '@fontsource/cormorant-garamond/latin-600.css'; // titres (police libre, hébergée dans l'app)
import '@fontsource/cormorant-garamond/latin-700.css'; // chiffres des dés
import '@fontsource/source-sans-3/latin-400.css'; // texte courant
import '@fontsource/source-sans-3/latin-600.css'; // texte en gras
import '@fontsource/almendra-sc/latin-400.css'; // titres de la fiche de personnage
import '@fontsource/caveat/latin-500.css'; // écriture manuscrite des champs remplis
import '@fontsource/gentium-plus/latin-400.css'; // texte de la fiche
import '@fontsource/gentium-plus/latin-700.css'; // libellés en gras
import '@fontsource/gentium-plus/latin-400-italic.css'; // petites légendes
import './styles/tokens.css'; // couleurs et tailles
import './styles/base.css'; // base
import './styles/layout.css'; // structure
import './styles/roller.css'; // écran du lanceur
import './styles/omens.css'; // scènes de présage
import './styles/characters.css'; // fiches de personnages
import './styles/archive.css'; // archive
import './styles/lonelog.css'; // carnets Lonelog
import './styles/table.css'; // table de jeu
import './styles/des.css'; // dés de la table de jeu
import { GAMES } from './games'; // liste des jeux
import { registerServiceWorker, updateAndReload } from './pwa/register'; // mode hors ligne
import { initArchive } from './screens/archive'; // écran de l'archive
import { initBrp } from './screens/brp'; // écran des fiches BRP
import { initGlobe } from './screens/globe'; // écran de la carte (globe)
import { initLonelog } from './screens/lonelog'; // écran des carnets Lonelog
import { initPerso } from './screens/perso'; // écran « Fiche personnage »
import { initOracles } from './screens/oracles'; // écran des oracles
import { initTable } from './screens/table'; // écran « Table de jeu »
import { initBoite } from './ui/boite'; // menu de gauche = boîte de choses
import { initCharacters } from './screens/characters'; // écran des personnages
import { initRoller } from './screens/roller'; // écran du lanceur
import { initDialogs, openDialog } from './ui/dialogs'; // fenêtres
import { byId } from './ui/dom'; // recherche d'élément
import { initInstall } from './ui/install'; // installation
import { initMenus } from './ui/menus'; // menus
import { initNav } from './ui/nav'; // navigation
import { initOmens } from './ui/omens'; // scènes de présage
import { applyGameTheme } from './ui/theme'; // teinte du jeu
import { initToast } from './ui/toast'; // messages
import { VERSION } from './version'; // numéro de version

// Fonctions posées par le script de sécurité de index.html.
declare global {
  interface Window {
    __bootOk?: () => void; // annonce que le démarrage a réussi
    __bootFail?: (e: unknown) => void; // annonce un échec de démarrage
    __resetApp?: () => Promise<void>; // supprime service worker et caches puis recharge
  }
}

try {
  applyGameTheme(GAMES[0]); // teinte du jeu, appliquée avant tout affichage
  byId('version').textContent = `v${VERSION}`; // numéro de version en bas du tiroir
  initToast(); // messages
  initOmens(); // scènes de présage
  initDialogs(); // fenêtres
  initMenus(); // menus
  byId('btn-help').addEventListener('click', () => openDialog('dialog-help')); // bouton « i »
  byId('btn-reload').addEventListener('click', () => void updateAndReload()); // double flèche du tiroir : recharge
  document.addEventListener('gesturestart', (e) => e.preventDefault()); // iPhone : pas de zoom par pincement
  byId('mi-update').addEventListener('click', () => void updateAndReload()); // « Chercher une mise à jour »
  byId('mi-reset').addEventListener('click', () => void window.__resetApp?.()); // « Réinitialiser et recharger »
  initRoller(); // écran du lanceur
  initCharacters(); // écran des personnages
  initArchive(); // écran de l'archive
  initBrp(); // écran des fiches BRP
  initGlobe(); // écran de la carte (globe)
  initLonelog(); // écran des carnets Lonelog
  initPerso(); // écran « Fiche personnage »
  initOracles(); // écran des oracles
  initTable(); // écran « Table de jeu »
  initBoite(); // sous-menus de la boîte de choses
  initNav(); // navigation (ouvre le dernier écran, pose la garde du bouton Retour)
  initInstall(); // installation
  void registerServiceWorker(); // mode hors ligne
  window.__bootOk?.(); // tout est démarré : on arrête le minuteur de sécurité
} catch (e) {
  window.__bootFail?.(e); // affiche l'écran d'erreur avec le bouton de réinitialisation
  throw e; // laisse aussi l'erreur dans la console
}
