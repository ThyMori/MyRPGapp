// Écran « Fiche personnage » du Lonelog : accès rapide à un personnage BRP (points de vie et de pouvoir, compétences à lancer)
// sans quitter l'écriture. Les fiches sont celles de GodHorizon (une seule copie en mémoire, partagée avec brp.ts).
import { bonusDegats, lignes, ppMax, pvMax } from '../brp/derive'; // calculs
import { CARACS, FAMILLES, type BrpChar } from '../brp/model'; // modèle
import { loadJson, saveJson } from '../state/storage'; // mémoire locale
import { dansLaBoite } from '../boite/marques'; // photocopies exclues
import { byId } from '../ui/dom'; // éléments
import { onScreenShown, showScreen } from '../ui/nav'; // navigation
import { brpEnregistrer, brpListe, brpOuvrir, lancer } from './brp'; // fiches BRP et lancer d'une compétence

let filtre = ''; // texte cherché dans les compétences

// Crée un élément avec du texte (toujours en textContent, jamais d'innerHTML).
function el<K extends keyof HTMLElementTagNameMap>(tag: K, texte?: string, classe?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag); // nouvel élément
  if (texte !== undefined) e.textContent = texte; // texte sûr
  if (classe) e.className = classe; // classe CSS
  return e;
}

// La fiche choisie (la première si le choix mémorisé n'existe plus).
function courante(): BrpChar | null {
  const liste = brpListe().filter((c) => dansLaBoite(c)); // fiches (sans les photocopies de la table)
  const id = loadJson('perso.sel'); // choix mémorisé
  return liste.find((c) => c.id === id) ?? liste[0] ?? null; // choisie, sinon première
}

// Champ numérique des points actuels (enregistré à la sortie du champ).
function points(libelle: string, valeur: number, min: number, max: number, fn: (v: number) => void): HTMLElement {
  const lab = el('label', undefined, 'brp-champ'); // libellé + champ
  const i = el('input', undefined, 'brp-num'); // champ
  i.type = 'number'; // clavier numérique
  i.inputMode = 'numeric'; // clavier numérique sur téléphone
  i.min = String(min); // borne basse
  i.max = String(max); // borne haute
  i.value = String(valeur); // valeur actuelle
  i.addEventListener('change', () => { const v = Number(i.value); if (Number.isFinite(v)) { fn(Math.min(max, Math.max(min, Math.round(v)))); brpEnregistrer(); afficher(); } }); // valeur bornée, enregistrée
  lab.append(el('span', libelle), i);
  return lab;
}

// Dessine l'écran.
function afficher(): void {
  const c = courante(); // personnage choisi
  const sel = byId<HTMLSelectElement>('perso-select'); // liste des personnages
  const corps = byId('perso-corps'); // zone de contenu
  const haut = corps.scrollTop; // position avant
  sel.replaceChildren(); // vide
  for (const x of brpListe().filter((c) => dansLaBoite(c))) sel.append(new Option(x.nom || 'Sans nom', x.id)); // un choix par fiche
  sel.hidden = !c; // rien à choisir sans fiche
  byId('btn-perso-complete').hidden = !c; // pas de fiche complète sans fiche
  corps.replaceChildren(); // vide
  if (!c) {
    corps.append(el('p', "Aucun personnage pour l'instant. Crée une fiche dans GodHorizon → Personnages : elle apparaîtra ici.", 'arch-vide'));
    const b = el('button', 'Créer un personnage', 'btn btn-primary'); // bouton
    b.type = 'button'; // pas un envoi de formulaire
    b.addEventListener('click', () => showScreen('fiche', 'perso')); // y va
    corps.append(b);
    return;
  }
  sel.value = c.id; // choix affiché
  const tete = el('section', undefined, 'brp-sec'); // en-tête
  tete.append(el('h3', `${c.nom || 'Sans nom'}${c.profession ? ` · ${c.profession}` : ''}`));
  const g = el('div', undefined, 'brp-grid'); // points
  g.append(points(`Points de vie (sur ${pvMax(c)})`, c.pvActuels, -20, pvMax(c), (v) => { c.pvActuels = v; }), points(`Points de pouvoir (sur ${ppMax(c)})`, c.ppActuels, 0, ppMax(c), (v) => { c.ppActuels = v; }));
  tete.append(g, el('p', `${CARACS.map((x) => `${x.court} ${c.caracs[x.id]}`).join(' · ')} · Bonus aux dégâts ${bonusDegats(c)}`, 'brp-aide')); // caractéristiques en une ligne
  corps.append(tete);
  const rech = el('input', undefined, 'arch-search'); // filtre
  rech.type = 'search'; // champ de recherche
  rech.placeholder = 'Chercher une compétence'; // indice
  rech.value = filtre; // valeur actuelle
  rech.setAttribute('aria-label', 'Chercher une compétence'); // nom pour les lecteurs d'écran
  const liste = el('div'); // liste des compétences
  const remplir = () => {
    liste.replaceChildren(); // vide
    const q = filtre.trim().toLowerCase(); // texte cherché
    const toutes = lignes(c).filter((l) => !q || l.label.toLowerCase().includes(q)); // compétences retenues
    for (const f of FAMILLES) {
      const lf = toutes.filter((l) => l.famille === f); // celles de la rubrique
      if (!lf.length) continue; // rubrique vide
      liste.append(el('h4', f));
      const grille = el('div', undefined, 'perso-comps'); // grille de boutons
      for (const l of lf) {
        const b = el('button', undefined, `perso-comp${l.coche ? ' coche' : ''}`); // un bouton par compétence
        b.type = 'button'; // pas un envoi de formulaire
        b.append(el('span', `${l.coche ? '✓ ' : ''}${l.label}`), el('strong', `${l.total} %`)); // nom et total
        b.addEventListener('click', () => lancer(c, l.id, l.label, l.total, l.perso, afficher)); // d100 contre la compétence
        grille.append(b);
      }
      liste.append(grille);
    }
    if (!toutes.length) liste.append(el('p', 'Aucune compétence ne correspond.', 'arch-vide')); // rien trouvé
  };
  rech.addEventListener('input', () => { filtre = rech.value; remplir(); }); // filtre en direct
  const sec = el('section', undefined, 'brp-sec'); // section des compétences
  sec.append(el('h3', 'Compétences'), el('p', 'Touche une compétence pour lancer le d100 ; le jet te sera proposé pour le carnet.', 'brp-aide'), rech, liste);
  corps.append(sec);
  remplir(); // première liste
  corps.scrollTop = haut; // même position après
}

// Branche l'écran.
export function initPerso(): void {
  byId<HTMLSelectElement>('perso-select').addEventListener('change', (e) => { saveJson('perso.sel', (e.target as HTMLSelectElement).value); afficher(); }); // change de personnage
  byId('btn-perso-carnet').addEventListener('click', () => showScreen('lonelog')); // retour au carnet
  byId('btn-perso-complete').addEventListener('click', () => { const c = courante(); if (c) { brpOuvrir(c); showScreen('fiche', 'perso'); } }); // fiche complète ; Retour revient ici
  onScreenShown('perso', afficher); // dessine quand l'écran apparaît
}
