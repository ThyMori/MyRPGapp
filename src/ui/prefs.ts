// Préférences de l'appareil, dans le menu ⚙ : couleur des dés (noir / blanc) et son.
import { previewDiceSound } from '../audio/diceSound'; // petit « toc » de confirmation
import { nextFx, sanitizeFx, type Fx } from '../omen3d/quality'; // niveau des effets des présages
import { otherStyle, sanitizeDiceMode, sanitizeDiceStyle, sanitizeSound, sanitizeVerdict, type DiceMode, type DiceStyle } from '../state/prefs'; // règles pures
import { loadJson, saveJson } from '../state/storage'; // mémoire locale
import { byId } from './dom'; // recherche d'élément
import { showToast } from './toast'; // messages

let style: DiceStyle = 'black'; // couleur des dés
let son = true; // son activé ?
let fx: Fx = 'high'; // niveau des effets des présages
let verdict = true; // annonce Réussite / Échec activée ?
let mode: DiceMode = 'app'; // qui lance les dés

// Qui lance les dés : l'application ou le joueur (dés réels).
export function diceMode(): DiceMode {
  return mode; // réglage courant
}

// L'annonce Réussite / Échec est-elle activée ?
export function verdictEnabled(): boolean {
  return verdict; // réglage courant
}

// Niveau des effets des présages.
export function fxLevel(): Fx {
  return fx; // réglage courant
}

// Le son est-il activé ?
export function soundEnabled(): boolean {
  return son; // réglage courant
}

// Pose la couleur sur la page : les variables CSS des dés en dépendent (src/styles/tokens.css).
function appliquerStyle(): void {
  document.documentElement.dataset.dice = style; // attribut lu par le CSS
}

// Met le texte des deux entrées du menu en accord avec les réglages.
function libelles(): void {
  byId('mi-dice-mode').textContent = `Dés : ${mode === 'app' ? "lancés par l'application" : 'lancés par moi (dés réels)'}`; // état courant
  byId('mi-dice-color').textContent = `Couleur des dés : ${style === 'black' ? 'noire' : 'blanche'}`; // état courant
  byId('mi-sound').textContent = `Son des dés : ${son ? 'activé' : 'coupé'}`; // état courant
  byId('mi-verdict').textContent = `Annonce Réussite / Échec : ${verdict ? 'activée' : 'coupée'}`; // état courant
  byId('mi-fx').textContent = `Effets des présages : ${fx === 'high' ? 'élevés' : fx === 'low' ? 'réduits' : 'simples'}`; // état courant
}

// Branche les préférences. onStyle est appelé quand la couleur change (pour reconstruire les dés).
export function initPrefs(onStyle: (s: DiceStyle) => void): void {
  style = sanitizeDiceStyle(loadJson('diceStyle')); // dernière couleur choisie
  son = sanitizeSound(loadJson('sound')); // dernier réglage du son
  fx = sanitizeFx(loadJson('fx')); // dernier niveau d'effets
  verdict = sanitizeVerdict(loadJson('verdict')); // dernier réglage de l'annonce
  mode = sanitizeDiceMode(loadJson('diceMode')); // dernier mode des dés
  appliquerStyle(); // applique tout de suite (avant la création de la 3D)
  libelles(); // texte des entrées de menu
  byId('mi-dice-mode').addEventListener('click', () => {
    mode = mode === 'app' ? 'irl' : 'app'; // bascule application ↔ dés réels
    saveJson('diceMode', mode); // mémorise
    libelles(); // met à jour le texte
    showToast(mode === 'app' ? "Les dés sont lancés par l'application." : 'Tu lances tes dés : l\'app te demandera le résultat (oracles et jets d100).', 'ok'); // retour
  });
  byId('mi-dice-color').addEventListener('click', () => {
    style = otherStyle(style); // bascule noir ↔ blanc
    saveJson('diceStyle', style); // mémorise
    appliquerStyle(); // applique
    libelles(); // met à jour le texte
    onStyle(style); // reconstruit les dés
    showToast(style === 'black' ? 'Dés noirs, chiffres rouges.' : 'Dés blancs, chiffres rouges.', 'ok'); // retour
  });
  byId('mi-fx').addEventListener('click', () => {
    fx = nextFx(fx); // élevés → réduits → simples
    saveJson('fx', fx); // mémorise
    libelles(); // met à jour le texte
    showToast(fx === 'high' ? 'Effets des présages : élevés.' : fx === 'low' ? 'Effets des présages : réduits (plus léger pour la batterie).' : 'Effets des présages : dessins simples.', 'ok'); // retour
  });
  byId('mi-verdict').addEventListener('click', () => {
    verdict = !verdict; // bascule
    saveJson('verdict', verdict); // mémorise
    libelles(); // met à jour le texte
    showToast(verdict ? 'Annonce Réussite / Échec activée.' : 'Annonce Réussite / Échec coupée.', 'ok'); // retour
  });
  byId('mi-sound').addEventListener('click', () => {
    son = !son; // bascule
    saveJson('sound', son); // mémorise
    libelles(); // met à jour le texte
    if (son) previewDiceSound(); // le « toc » prouve que le son marche (et réveille l'audio)
    showToast(son ? 'Son des dés activé.' : 'Son des dés coupé.', 'ok'); // retour
  });
}
