// Lanceur de dés de la table de jeu : fenêtre « Quels dés lancer ? » (une figure par type de dé : on clique autant de fois que de dés voulus),
// lancer en 3D (ou saisie des dés réels), puis un petit panneau de résultat avec « Ajouter au carnet ».
import { captureJet } from '../lonelog/capture'; // texte Lonelog d'un jet
import { cryptoRng } from '../rules/rng'; // tirage sûr
import { lancerDesTable } from '../screens/roller'; // dés 3D
import { proposerCapture } from '../screens/lonelog'; // propose d'ajouter au carnet
import { LIBELLE_DE, MAX_DES, TYPES_DE, lireDeTable, modifierChoix, nettoyerChoix, nombreDeDes, planDe3d, resumer, tirer, type Choix, type DeTire, type TypeDe } from '../table/des'; // règles pures
import { loadJson, saveJson } from '../state/storage'; // mémoire locale
import { byId } from './dom'; // éléments
import { openDialog } from './dialogs'; // fenêtres
import { figureDe } from './figuresDes'; // figures
import { diceMode } from './prefs'; // mode des dés (application / réels)
import { ouvrirThemes } from './themesDes'; // fenêtre des thèmes
import { texteModif, type Jet } from '../table/journal'; // journal des jets
import { showToast } from './toast'; // messages

// Liens avec le plateau de dés (qui dépend de ce fichier : on évite l'import circulaire) : modificateur à ajouter, et journal qui note le jet.
let lireModif: () => number = () => 0; // modificateur du prochain jet
let noterJet: (j: Jet) => void = () => {}; // note le jet dans le journal
export function brancherJets(modif: () => number, noter: (j: Jet) => void): void { lireModif = modif; noterJet = noter; }

let modifSup = 0; // nombre ajouté par un raccourci (pour le prochain résultat)
let choix: Choix = {}; // dés choisis
let derniers: Choix = {}; // dernier jet (pour « Relancer »)
let etapeSaisie = false; // la fenêtre montre-t-elle la saisie des dés réels ?
let champsSaisie: { type: TypeDe; champ: HTMLInputElement }[] = []; // champs de la saisie des dés réels

// Crée un élément avec une classe et un texte (textContent : jamais de HTML).
function el<K extends keyof HTMLElementTagNameMap>(tag: K, classe: string, texte?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag); // élément
  e.className = classe; // classe
  if (texte !== undefined) e.textContent = texte; // texte
  return e;
}

// Texte « 3 D6 + D12 » du choix en cours.
function texteChoix(c: Choix): string {
  const m = TYPES_DE.filter((t) => c[t]).map((t) => `${(c[t] ?? 0) > 1 ? `${c[t]} ` : ''}${LIBELLE_DE[t]}`); // morceaux
  return m.length ? m.join(' + ') : 'Aucun dé choisi : clique sur une figure.'; // phrase
}

// Redessine la grille des figures et le texte du choix.
function dessiner(): void {
  const grille = byId('des-grille'); // zone des figures
  grille.replaceChildren(); // vide
  for (const t of TYPES_DE) {
    const n = choix[t] ?? 0; // nombre de dés de ce type
    const cellule = el('div', 'des-cellule'); // une figure et son « − »
    const b = el('button', 'des-bouton'); // figure cliquable
    b.type = 'button';
    b.setAttribute('aria-label', `Ajouter un ${LIBELLE_DE[t]}${n ? ` (${n} choisis)` : ''}`); // libellé accessible
    b.append(figureDe(t), el('span', 'des-nom', LIBELLE_DE[t])); // dessin et nom
    if (n > 0) b.append(el('span', 'des-compte', String(n))); // pastille du nombre
    b.addEventListener('click', () => { choix = modifierChoix(choix, t, 1); if (nombreDeDes(choix) >= MAX_DES && (choix[t] ?? 0) === n) showToast(`${MAX_DES} dés au plus.`, 'error'); dessiner(); }); // un dé de plus
    cellule.append(b);
    if (n > 0) {
      const moins = el('button', 'des-moins', '−'); // un dé de moins
      moins.type = 'button';
      moins.setAttribute('aria-label', `Retirer un ${LIBELLE_DE[t]}`);
      moins.addEventListener('click', () => { choix = modifierChoix(choix, t, -1); dessiner(); });
      cellule.append(moins);
    }
    grille.append(cellule);
  }
  byId('des-choix').textContent = texteChoix(choix); // phrase
  byId<HTMLButtonElement>('btn-des-lancer').disabled = nombreDeDes(choix) === 0; // rien à lancer
}

// Montre l'étape « choisir » ou l'étape « saisir mes dés ».
function montrer(saisie: boolean): void {
  etapeSaisie = saisie; // étape courante
  byId('des-grille').hidden = saisie; // figures
  byId('des-saisie').hidden = !saisie; // champs
  byId('des-titre').textContent = saisie ? 'Tes dés' : 'Quels dés lancer ?'; // titre
  byId('btn-des-lancer').textContent = saisie ? 'Valider' : diceMode() === 'irl' ? 'Saisir mes dés' : 'Lancer'; // bouton principal
  byId('btn-des-theme').addEventListener('click', ouvrirThemes); // thème des dés
  byId('btn-des-vider').hidden = saisie; // « Vider » seulement au choix
  byId('des-aide').textContent = saisie
    ? "Tape le résultat de chaque dé. D12 de l'Anneau : 1 à 10, O pour l'Œil, G pour Gandalf."
    : "Clique une figure autant de fois que de dés voulus (3 D6 = trois clics sur le D6). Le D6 ★ porte un symbole sur le 6 (L'Anneau Unique, Year Zero : on compte les 6)."; // consigne
}

// Fabrique les champs de saisie des dés réels.
function preparerSaisie(): void {
  const zone = byId('des-saisie'); // zone
  zone.replaceChildren(); // vide
  champsSaisie = []; // plus de champs
  for (const t of TYPES_DE) {
    for (let i = 0; i < (choix[t] ?? 0); i++) {
      const l = el('label', 'des-ligne'); // une ligne
      const champ = el('input', 'brp-num des-champ'); // champ du dé
      champ.type = 'text'; champ.inputMode = t === 'd12t' ? 'text' : 'numeric'; champ.autocomplete = 'off'; // saisie courte
      champ.setAttribute('aria-label', `Résultat du ${LIBELLE_DE[t]} n° ${i + 1}`);
      l.append(el('span', 'des-ligne-nom', LIBELLE_DE[t]), champ); // nom et champ
      zone.append(l);
      champsSaisie.push({ type: t, champ });
    }
  }
  champsSaisie[0]?.champ.focus(); // curseur dans le premier
}

// Lit les dés tapés ; null (et message) si l'un est invalide.
function lireSaisie(): DeTire[] | null {
  const des: DeTire[] = []; // dés lus
  for (const { type, champ } of champsSaisie) {
    const d = lireDeTable(type, champ.value); // lecture
    if (!d) { showToast(`Résultat invalide pour le ${LIBELLE_DE[type]} : « ${champ.value.trim() || 'vide'} ».`, 'error'); champ.focus(); return null; } // refuse
    des.push(d);
  }
  return des;
}

// Texte « 2d6 + d20 » des dés tirés.
function texteDesTires(des: DeTire[]): string {
  return TYPES_DE.filter((t) => des.some((d) => d.type === t)).map((t) => { const n = des.filter((d) => d.type === t).length; return `${n > 1 ? n : ''}${LIBELLE_DE[t].toLowerCase()}`; }).join(' + '); // un groupe par type
}

// Montre le panneau de résultat.
function afficherResultat(des: DeTire[]): void {
  const r = resumer(des); // résumé
  const modif = lireModif() + modifSup; // plateau + raccourci
  modifSup = 0; // consommé
  // modificateur posé sur le plateau (remis à zéro par le journal après notre lecture)
  if (modif) r.lignes.push(`Modificateur${texteModif(modif)}`); // visible dans le résultat
  noterJet({ t: Date.now(), texte: `${texteDesTires(des)}${texteModif(modif)}`, detail: r.lignes.filter((l) => !l.startsWith('Modificateur')).join(' ; '), total: r.total + modif }); // journal
  const zone = byId('des-lignes'); // lignes
  zone.replaceChildren(...r.lignes.map((l) => el('p', 'des-ligne-res', l))); // une ligne par type (textContent)
  byId('des-total').textContent = String(r.total + modif); // total
  byId('des-six').textContent = r.six === null ? '' : `${r.six} six`; // nombre de 6
  byId('des-six').hidden = r.six === null; // visible s'il y a des d6 ★
  byId('des-resultat').hidden = false; // montre
  byId('btn-des-carnet').onclick = () => proposerCapture(captureJet(r.jet)); // « Ajouter au carnet »
}

// Anime (mode application) puis montre le résultat.
function jouer(des: DeTire[], anime: boolean): void {
  byId('des-resultat').hidden = true; // cache l'ancien résultat
  derniers = { ...choix }; // retient pour « Relancer »
  saveJson('table.des', choix); // retient le choix
  if (!anime) { afficherResultat(des); return; } // dés réels : pas d'animation
  const plan = planDe3d(des); // types et faces de la scène
  lancerDesTable(plan.kinds, plan.faces, () => afficherResultat(des)); // dés 3D, puis résultat
}

// Bouton principal de la fenêtre : lancer, passer à la saisie, ou valider la saisie.
function valider(): void {
  if (nombreDeDes(choix) === 0) { showToast('Choisis au moins un dé.', 'error'); return; } // rien à faire
  if (etapeSaisie) {
    const des = lireSaisie(); // dés tapés
    if (!des) return; // invalide
    byId<HTMLDialogElement>('dialog-des').close(); // ferme
    jouer(des, false); // résultat direct
    return;
  }
  if (diceMode() === 'irl') { preparerSaisie(); montrer(true); return; } // dés réels : on saisit
  byId<HTMLDialogElement>('dialog-des').close(); // ferme
  jouer(tirer(choix, cryptoRng), true); // tirage de l'appareil, puis animation
}

// Lance tout de suite un dé du plateau (avec le modificateur) ; en mode dés réels, ouvre la saisie.
export function lancerRapide(type: TypeDe): void {
  choix = { [type]: 1 }; // un seul dé
  if (diceMode() === 'irl') { ouvrirLanceur(); return; } // dés réels : on saisit
  jouer(tirer(choix, cryptoRng), true); // tirage puis animation
}

// Lance tout de suite un jet prêt (raccourci) : ces dés, plus ce nombre. En mode dés réels, ouvre la saisie.
export function lancerChoix(c: Choix, extra: number): void {
  choix = nettoyerChoix(c); // dés du raccourci
  modifSup = extra; // ajouté au résultat
  if (diceMode() === 'irl') { ouvrirLanceur(); return; } // dés réels : on saisit
  jouer(tirer(choix, cryptoRng), true); // tirage puis animation
}

// Ouvre la fenêtre de choix des dés.
export function ouvrirLanceur(): void {
  montrer(false); // étape du choix
  dessiner(); // figures
  openDialog('dialog-des'); // ouvre
}

// Branche le lanceur.
export function initLanceurDes(): void {
  choix = nettoyerChoix(loadJson('table.des')); // dernier choix
  derniers = { ...choix }; // pour « Relancer »
  byId('btn-des-lancer').addEventListener('click', valider); // lancer / saisir / valider
  byId('btn-des-vider').addEventListener('click', () => { choix = {}; dessiner(); }); // vide
  byId('btn-des-fermer').addEventListener('click', () => { byId('des-resultat').hidden = true; }); // ferme le résultat
  byId('btn-des-autres').addEventListener('click', ouvrirLanceur); // choisir d'autres dés
  byId('btn-des-relancer').addEventListener('click', () => {
    choix = nettoyerChoix(derniers); // les mêmes dés
    if (nombreDeDes(choix) === 0) { ouvrirLanceur(); return; } // rien à relancer
    if (diceMode() === 'irl') { ouvrirLanceur(); valider(); return; } // dés réels : on saisit de nouveau
    jouer(tirer(choix, cryptoRng), true); // nouveau tirage
  });
}
