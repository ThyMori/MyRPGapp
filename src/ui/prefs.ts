// Préférences de l'appareil, dans le menu ⚙ : couleur des dés (noir / blanc) et son.
import { prechargerSonsDes, previewDiceSound, reglerVolumeDes } from '../audio/diceSound'; // sons des dés
import { nextFx, sanitizeFx, type Fx } from '../omen3d/quality'; // niveau des effets des présages
import { sanitizeDiceMode, sanitizeDiceStyle, sanitizeSound, sanitizeVerdict, sanitizeVolume, volumeSuivant, type DiceMode, type DiceStyle } from '../state/prefs'; // règles pures
import { loadJson, saveJson } from '../state/storage'; // mémoire locale
import { themeDe } from '../dice3d/themes'; // thèmes de dés
import { byId } from './dom'; // recherche d'élément
import { showToast } from './toast'; // messages

let style: DiceStyle = 'noir'; // thème des dés
let son = true; // son activé ?
let fx: Fx = 'high'; // niveau des effets des présages
let verdict = true; // annonce Réussite / Échec activée ?
let mode: DiceMode = 'app'; // qui lance les dés
let volume = 0.8; // volume des sons des dés (0 à 1)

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

// Le thème des dés courant (identifiant).
export function diceTheme(): DiceStyle {
  return style; // réglage courant
}

// Choisit un thème (fenêtre des thèmes) : applique, mémorise, reconstruit les dés.
export function setDiceTheme(id: DiceStyle): void {
  style = sanitizeDiceStyle(id); // thème valide
  saveJson('diceStyle', style); // mémorise
  appliquerStyle(); // applique
  libelles(); // texte du menu
  surTheme?.(style); // reconstruit les dés
}

let surTheme: ((s: DiceStyle) => void) | null = null; // rappel « le thème a changé »

// Pose la couleur sur la page : les variables CSS des dés en dépendent (src/styles/tokens.css).
function appliquerStyle(): void {
  document.documentElement.dataset.dice = style; // attribut lu par le CSS
}

// Met le texte des deux entrées du menu en accord avec les réglages.
function libelles(): void {
  byId('mi-dice-mode').textContent = `Dés : ${mode === 'app' ? "lancés par l'application" : 'lancés par moi (dés réels)'}`; // état courant
  byId('mi-dice-color').textContent = `Thème des dés : ${themeDe(style).nom}`; // état courant
  byId('mi-sound').textContent = `Son des dés : ${son ? 'activé' : 'coupé'}`; // état courant
  byId('mi-volume').textContent = `Volume des dés : ${Math.round(volume * 100)} %`; // volume courant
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
  volume = sanitizeVolume(loadJson('soundVolume')); // dernier volume
  reglerVolumeDes(volume); // applique
  window.addEventListener('pointerdown', prechargerSonsDes, { once: true }); // charge les enregistrements au premier toucher (le son a besoin d'un geste)
  surTheme = onStyle; // retient le rappel
  appliquerStyle(); // applique tout de suite (avant la création de la 3D)
  libelles(); // texte des entrées de menu
  byId('mi-dice-mode').addEventListener('click', () => {
    mode = mode === 'app' ? 'irl' : 'app'; // bascule application ↔ dés réels
    saveJson('diceMode', mode); // mémorise
    libelles(); // met à jour le texte
    showToast(mode === 'app' ? "Les dés sont lancés par l'application." : 'Tu lances tes dés : l\'app te demandera le résultat (oracles et jets d100).', 'ok'); // retour
  });
  byId('mi-fx').addEventListener('click', () => {
    fx = nextFx(fx); // élevés → réduits → simples
    saveJson('fx', fx); // mémorise
    libelles(); // met à jour le texte
    showToast(fx === 'high' ? 'Effets des présages : élevés.' : fx === 'low' ? 'Effets des présages : réduits (plus léger pour la batterie).' : 'Effets des présages : dessins simples.', 'ok'); // retour
  });
  byId('mi-volume').addEventListener('click', () => {
    volume = volumeSuivant(volume); // niveau suivant
    saveJson('soundVolume', volume); // mémorise
    reglerVolumeDes(volume); // applique
    libelles(); // met à jour le texte
    if (son) previewDiceSound(); // fait entendre le nouveau volume
    showToast(`Volume des dés : ${Math.round(volume * 100)} %.`, 'ok'); // retour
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
