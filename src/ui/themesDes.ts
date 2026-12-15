// Fenêtre « Thème des dés » : une vignette par thème (aperçu aux couleurs du thème), un clic choisit et applique le thème, avec un petit essai sonore.
import { THEMES } from '../dice3d/themes'; // thèmes de dés
import { previewDiceSound } from '../audio/diceSound'; // essai sonore
import { byId } from './dom'; // éléments
import { openDialog } from './dialogs'; // fenêtres
import { figureDe } from './figuresDes'; // dessin d'un dé
import { diceTheme, setDiceTheme, soundEnabled } from './prefs'; // réglages

// Crée un élément avec classe et texte (textContent : jamais de HTML).
function el<K extends keyof HTMLElementTagNameMap>(tag: K, classe: string, texte?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag); // élément
  e.className = classe; // classe
  if (texte !== undefined) e.textContent = texte; // texte
  return e;
}

// Redessine les vignettes (la vignette du thème courant est marquée).
function dessiner(): void {
  const zone = byId('des-themes'); // zone
  zone.replaceChildren(); // vide
  for (const t of THEMES) {
    const b = el('button', 'des-theme'); // vignette
    b.type = 'button';
    b.dataset.apercu = t.id; // les variables CSS du thème s'appliquent à la vignette
    b.setAttribute('aria-pressed', String(t.id === diceTheme())); // thème courant
    const dessin = el('span', 'des-theme-dessin'); // trois dés aux couleurs du thème
    dessin.append(figureDe('d20'), figureDe('d6'), figureDe('d12'));
    b.append(dessin, el('span', 'des-theme-nom', t.nom), el('span', 'des-theme-desc', t.description)); // dessin, nom, description
    b.addEventListener('click', () => { setDiceTheme(t.id); dessiner(); if (soundEnabled()) previewDiceSound(); }); // choisit, redessine, essai sonore
    zone.append(b);
  }
}

// Ouvre la fenêtre.
export function ouvrirThemes(): void {
  dessiner(); // vignettes
  openDialog('dialog-des-theme'); // ouvre
}

// Branche l'entrée du menu ⚙.
export function initThemesDes(): void {
  byId('mi-dice-color').addEventListener('click', ouvrirThemes); // menu ⚙ › Thème des dés
}
