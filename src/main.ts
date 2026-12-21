// Point d'entrée de l'app : charge les styles et les polices, puis démarre la table.
import '@fontsource/cormorant-garamond/latin-600.css'; // titres (police libre, hébergée dans l'app)
import '@fontsource/source-sans-3/latin-400.css'; // texte courant
import '@fontsource/source-sans-3/latin-600.css'; // texte en gras
import '@fontsource/caveat/latin-500.css'; // écriture manuscrite des fiches (police libre OFL)
import './styles/tokens.css'; // couleurs et tailles
import './styles/base.css'; // base
import './styles/table.css'; // table et volet
import './styles/pj.css'; // fiches de personnages
import './styles/joueur.css'; // fenêtre joueur
import { registerServiceWorker, updateAndReload } from './pwa/register'; // mode hors ligne
import { initTable } from './screens/table'; // la table
import { initEcranJoueur } from './screens/ecranJoueur'; // fenêtre joueur (adresse ?joueur)
import { byId } from './ui/dom'; // recherche d'élément
import { initToast } from './ui/toast'; // messages
import { initVoletCartes } from './ui/voletCartes'; // section Cartes du volet
import { initVoletPj } from './ui/voletPj'; // section Personnages › PJ du volet
import { initVoletPnj } from './ui/voletPnj'; // section Personnages › PNJ du volet
import { initVoletVoyage } from './ui/voletVoyage'; // menu Voyage
import { initVoletTables } from './ui/voletTables'; // menu Tables
import { VERSION } from './version'; // numéro de version

// Fonctions posées par le script de sécurité de index.html.
declare global {
  interface Window {
    __bootOk?: () => void; // annonce que le démarrage a réussi
    __bootFail?: (e: unknown) => void; // annonce un échec de démarrage
    __resetApp?: () => Promise<void>; // supprime service worker et caches puis recharge
  }
}

if (new URLSearchParams(location.search).has('joueur')) {
  // Seconde fenêtre « écran joueur » : une table à part, sans volet ni données du MJ.
  try { initEcranJoueur(); window.__bootOk?.(); } catch (e) { window.__bootFail?.(e); throw e; } // démarre ou affiche l'erreur
} else try {
  byId('version').textContent = `v${VERSION}`; // numéro de version en bas du volet
  initToast(); // messages
  initTable(); // table, volet, textures
  initVoletCartes(); // cartes : dossiers, images, PDF
  initVoletPj(); // personnages : fiches de PJ
  initVoletPnj(); // personnages : adversaires et PNJ
  initVoletVoyage(); // voyages : fiches de voyage
  initVoletTables(); // tables : plusieurs parties, export, import
  byId('btn-maj').addEventListener('click', () => void updateAndReload()); // « Chercher une mise à jour »
  document.addEventListener('gesturestart', (e) => e.preventDefault()); // iPhone : pas de zoom par pincement
  void registerServiceWorker(); // mode hors ligne
  window.__bootOk?.(); // tout est démarré : on arrête le minuteur de sécurité
} catch (e) {
  window.__bootFail?.(e); // affiche l'écran d'erreur avec le bouton de réinitialisation
  throw e; // laisse aussi l'erreur dans la console
}
