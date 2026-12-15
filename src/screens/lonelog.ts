// Écran « Carnets » (Lonelog) : la liste des histoires et l'éditeur. Une histoire s'écrit ligne par ligne ;
// dans la marge de chaque ligne, une liste déroulante choisit son type (action, jet, scène…) et fixe la notation Lonelog.
// Tout est gardé sur l'appareil, enregistrement automatique.
import { reconnaitreSymbole, typeSuivant } from '../lonelog/flow'; // aides à la saisie
import { exporter, type FormatExport } from '../lonelog/format'; // écriture
import { CHAMPS_META, GROUPES, META_DEF, TYPES, aujourdhui, estScene, nouvelId, nouvelleLigne, typeDef, type Carnet, type Ligne, type LigneType } from '../lonelog/model'; // modèle
import type { CaptureLigne } from '../lonelog/capture'; // lignes proposées
import { carnetNeuf } from '../lonelog/neuf'; // carnet neuf
import { etiquetteSuivante, typeDeEtiquette } from '../lonelog/numbering'; // numérotation
import { lireLonelog } from '../lonelog/parse'; // lecture d'un fichier
import { MAX_CARNETS, MAX_LIGNES, MAX_TEXTE } from '../lonelog/sanitize'; // limites
import { loadCarnets, saveCarnets } from '../state/lonelog'; // stockage
import { loadJson, saveJson } from '../state/storage'; // dernier carnet ouvert
import { byId } from '../ui/dom'; // éléments
import { openDialog } from '../ui/dialogs'; // fenêtres
import { onScreenShown, showScreen } from '../ui/nav'; // navigation
import { showToast } from '../ui/toast'; // messages

let carnets: Carnet[] = []; // tous les carnets
let ouvert: Carnet | null = null; // carnet en cours d'écriture (null = la liste)
let minuteur: number | undefined; // compte à rebours de l'enregistrement
let enAttente = false; // des changements ne sont pas encore enregistrés
let aSupprimer: string | null = null; // carnet dont la suppression attend confirmation
let formatExport: FormatExport = 'numerique'; // format choisi dans la fenêtre d'export

// Les carnets en mémoire (la boîte de choses les range, la table en lit des extraits).
export function carnetsListe(): Carnet[] {
  return carnets; // la liste vivante
}

// Ouvre le carnet d'identifiant `id` (l'appelant affiche ensuite l'écran). Rend faux s'il n'existe plus.
export function carnetOuvrir(id: string): boolean {
  const c = carnets.find((x) => x.id === id); // le carnet
  if (!c) return false; // supprimé
  ouvert = c; // carnet courant
  saveJson('lonelog.open', c.id); // le retrouvera au prochain lancement
  saveJson('lonelog.last', c.id); // dernier carnet utilisé
  return true;
}

// Un carnet est-il ouvert ? (utilisé par le bouton Retour)
export function isLonelogOpen(): boolean {
  return ouvert !== null; // état courant
}

// Ferme le carnet et revient à la liste.
export function closeLonelog(): void {
  enregistrerMaintenant(); // rien ne se perd
  ouvert = null; // plus de carnet ouvert
  saveJson('lonelog.open', null); // oublie le carnet ouvert
  afficher(); // redessine
}

// Crée un élément avec du texte (toujours en textContent, jamais d'innerHTML).
function el<K extends keyof HTMLElementTagNameMap>(tag: K, texte?: string, classe?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag); // nouvel élément
  if (texte !== undefined) e.textContent = texte; // texte sûr
  if (classe) e.className = classe; // classe CSS
  return e;
}

// ───────────── Enregistrement ─────────────

// Écrit tout de suite ; prévient si le stockage refuse.
function enregistrerMaintenant(): void {
  window.clearTimeout(minuteur); // plus de compte à rebours
  if (!enAttente) return; // rien à écrire
  enAttente = false; // c'est fait
  const ok = saveCarnets(carnets); // écrit
  if (!ok) showToast("Impossible d'enregistrer : le stockage de l'appareil est plein ou bloqué. Exporte ton carnet pour ne rien perdre.", 'error'); // dit quoi faire
  majStatut(ok ? "Enregistré sur l'appareil" : 'Non enregistré !'); // affiche
}

// Programme l'enregistrement dans un instant (on attend la fin de la frappe).
function planifier(): void {
  if (ouvert) ouvert.modifieLe = Date.now(); // date de modification
  enAttente = true; // des changements attendent
  majStatut('Modifié…'); // affiche
  window.clearTimeout(minuteur); // repart de zéro
  minuteur = window.setTimeout(enregistrerMaintenant, 500); // dans une demi-seconde
}

// Met à jour le petit texte d'état de la barre.
function majStatut(texte: string): void {
  const s = document.getElementById('ll-saved'); // zone d'état
  if (s) s.textContent = texte; // texte
}

// ───────────── Liste des carnets ─────────────

// Ajoute un carnet, l'enregistre et l'ouvre.
function ajouterEtOuvrir(c: Carnet): void {
  carnets.unshift(c); // en tête de liste
  carnets = carnets.slice(0, MAX_CARNETS); // plafond
  enAttente = true; // à écrire
  enregistrerMaintenant(); // écrit
  ouvrir(c); // ouvre
}

// Ouvre un carnet.
function ouvrir(c: Carnet): void {
  ouvert = c; // carnet courant
  saveJson('lonelog.open', c.id); // le retrouvera au prochain lancement
  saveJson('lonelog.last', c.id); // dernier carnet utilisé (pour y ranger les jets des fiches)
  afficher(); // redessine
}

// Date lisible d'un horodatage.
function dateLisible(ms: number): string {
  return new Date(ms).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }); // « 12 déc. 2026 »
}

// Dessine la liste des carnets.
function dessinerListe(): void {
  const liste = byId('ll-list'); // zone de liste
  liste.replaceChildren(); // vide
  byId('ll-empty').hidden = carnets.length > 0; // message si aucun carnet
  const tries = [...carnets].sort((a, b) => b.modifieLe - a.modifieLe); // le plus récent d'abord
  for (const c of tries) {
    const li = el('li', undefined, 'll-carte'); // une carte
    const ouvrirBtn = el('button', undefined, 'll-carte-ouvrir'); // bouton d'ouverture
    ouvrirBtn.type = 'button'; // pas un envoi de formulaire
    ouvrirBtn.append(el('span', c.titre.trim() || 'Sans titre', 'll-carte-titre')); // titre
    const scenes = c.lignes.filter((l) => estScene(l.type)).length; // nombre de scènes
    ouvrirBtn.append(el('span', `${scenes} scène${scenes > 1 ? 's' : ''} · ${c.lignes.length} lignes · modifié le ${dateLisible(c.modifieLe)}`, 'll-carte-info')); // détails
    ouvrirBtn.addEventListener('click', () => ouvrir(c)); // ouvre
    const sup = el('button', '✕', 'll-carte-sup'); // suppression
    sup.type = 'button'; // pas un envoi de formulaire
    sup.setAttribute('aria-label', `Supprimer le carnet ${c.titre || 'sans titre'}`); // nom pour les lecteurs d'écran
    sup.addEventListener('click', () => demanderSuppression(c)); // demande confirmation
    li.append(ouvrirBtn, sup);
    liste.append(li);
  }
}

// Demande confirmation avant de supprimer.
function demanderSuppression(c: Carnet): void {
  aSupprimer = c.id; // carnet visé
  byId('ll-delete-name').textContent = c.titre.trim() || 'Sans titre'; // nom (textContent : jamais de HTML)
  openDialog('dialog-ll-delete'); // fenêtre de confirmation
}

// Supprime pour de bon le carnet confirmé.
function supprimer(): void {
  if (!aSupprimer) return; // rien à supprimer
  carnets = carnets.filter((c) => c.id !== aSupprimer); // retire
  aSupprimer = null; // fait
  enAttente = true; // à écrire
  enregistrerMaintenant(); // écrit
  dessinerListe(); // redessine
}

// ───────────── Éditeur ─────────────

// Ajuste la hauteur d'une zone de texte à son contenu.
function ajuster(t: HTMLTextAreaElement): void {
  t.style.height = 'auto'; // repart de la hauteur naturelle
  t.style.height = `${t.scrollHeight}px`; // épouse le contenu
}

// Zone de texte principale d'une ligne (ou son premier champ).
function champPrincipal(rangee: Element): HTMLElement | null {
  return rangee.querySelector<HTMLElement>('textarea.ll-txt') ?? rangee.querySelector<HTMLElement>('input'); // texte, sinon premier champ
}

// Met le curseur dans une ligne (au début ou à la fin).
function viser(rangee: Element | null, fin = true): void {
  const champ = rangee ? champPrincipal(rangee) : null; // champ à viser
  if (!champ) return; // rien à viser
  champ.focus(); // curseur
  if (champ instanceof HTMLTextAreaElement) { const p = fin ? champ.value.length : 0; champ.setSelectionRange(p, p); } // fin ou début du texte
  rangee?.scrollIntoView({ block: 'nearest' }); // reste visible
}

// L'élément d'une ligne dans la page.
function rangeeDe(l: Ligne): HTMLElement | null {
  return document.querySelector<HTMLElement>(`.ll-ligne[data-id="${CSS.escape(l.id)}"]`); // cherche par identifiant
}

// Insère une ligne après `apres` (au début si null) et la rend visible. Rend la ligne créée.
function inserer(apres: Ligne | null, type: LigneType, texte = ''): Ligne | null {
  const c = ouvert; // carnet courant
  if (!c || c.lignes.length >= MAX_LIGNES) { showToast('Ce carnet a atteint sa taille maximale.', 'error'); return null; } // plafond
  const pos = apres ? c.lignes.indexOf(apres) + 1 : 0; // position d'insertion
  const l = nouvelleLigne(type, texte, etiquetteSuivante(c.lignes.slice(0, pos), type)); // ligne neuve, numérotée
  if (type === 'session') l.date = aujourdhui(); // session datée du jour
  c.lignes.splice(pos, 0, l); // dans le modèle
  const rangee = construireLigne(l); // dans la page
  const ref = apres ? rangeeDe(apres) : null; // ligne d'avant dans la page
  if (ref) ref.after(rangee); else byId('ll-lignes').prepend(rangee); // à sa place
  ajusterTout(rangee); // hauteurs
  planifier(); // à enregistrer
  return l;
}

// Supprime une ligne.
function retirer(l: Ligne): void {
  const c = ouvert; // carnet courant
  if (!c) return; // rien d'ouvert
  const i = c.lignes.indexOf(l); // position
  if (i < 0) return; // déjà partie
  const voisine = c.lignes[i - 1] ?? c.lignes[i + 1]; // ligne où aller ensuite
  c.lignes.splice(i, 1); // du modèle
  rangeeDe(l)?.remove(); // de la page
  if (voisine) viser(rangeeDe(voisine), i > 0); // curseur sur la voisine
  planifier(); // à enregistrer
}

// Déplace une ligne vers le haut (-1) ou le bas (+1).
function deplacer(l: Ligne, sens: -1 | 1): void {
  const c = ouvert; // carnet courant
  if (!c) return; // rien d'ouvert
  const i = c.lignes.indexOf(l); // position
  const j = i + sens; // nouvelle position
  if (i < 0 || j < 0 || j >= c.lignes.length) return; // au bout
  [c.lignes[i], c.lignes[j]] = [c.lignes[j], c.lignes[i]]; // échange dans le modèle
  const a = rangeeDe(c.lignes[i]); // page : l'autre ligne
  const b = rangeeDe(l); // page : cette ligne
  if (a && b) { if (sens < 0) b.after(a); else a.after(b); } // échange dans la page
  b?.scrollIntoView({ block: 'nearest' }); // reste visible
  planifier(); // à enregistrer
}

// Change le type d'une ligne : numérote si besoin, redessine la ligne en gardant le curseur.
function changerType(l: Ligne, nouveau: LigneType, garderTexte = true): void {
  const c = ouvert; // carnet courant
  const rangee = rangeeDe(l); // ligne dans la page
  if (!c || !rangee) return; // rien à faire
  const avant = c.lignes.slice(0, c.lignes.indexOf(l)); // lignes qui précèdent
  if (estScene(nouveau) || nouveau === 'session') {
    const garde = estScene(nouveau) && l.etiq && typeDeEtiquette(l.etiq) === nouveau; // le numéro actuel convient déjà
    if (!garde) l.etiq = etiquetteSuivante(avant, nouveau); // sinon on propose le suivant
    if (nouveau === 'session' && !l.date) l.date = aujourdhui(); // session datée du jour
  } else {
    l.etiq = ''; // plus de numéro
  }
  if (!garderTexte) l.texte = ''; // texte vidé si demandé
  l.type = nouveau; // nouveau type
  const neuve = construireLigne(l); // ligne redessinée
  rangee.replaceWith(neuve); // à la place de l'ancienne
  ajusterTout(neuve); // hauteurs
  viser(neuve); // curseur
  planifier(); // à enregistrer
}

// Ajuste les hauteurs de toutes les zones de texte d'une ligne (après la mise en page).
function ajusterTout(rangee: Element): void {
  requestAnimationFrame(() => { for (const t of Array.from(rangee.querySelectorAll('textarea'))) ajuster(t); }); // une fois la ligne affichée
}

// Colle un texte de plusieurs lignes : on le lit comme du Lonelog et on crée une ligne par élément.
function collerPlusieursLignes(l: Ligne, brut: string): boolean {
  const c = ouvert; // carnet courant
  if (!c) return false; // rien d'ouvert
  const lu = lireLonelog(brut); // lecture
  if (lu.lignes.length < 2) return false; // un seul élément : collage normal
  const pos = c.lignes.indexOf(l); // position de la ligne visée
  const vide = l.texte.trim() === '' && !estScene(l.type) && l.type !== 'session'; // ligne vide : on la remplace
  const place = Math.min(lu.lignes.length, MAX_LIGNES - c.lignes.length + (vide ? 1 : 0)); // ce qui tient encore
  if (place <= 0) { showToast('Ce carnet a atteint sa taille maximale.', 'error'); return true; } // plafond
  c.lignes.splice(vide ? pos : pos + 1, vide ? 1 : 0, ...lu.lignes.slice(0, place)); // dans le modèle
  dessinerLignes(); // redessine tout
  viser(rangeeDe(lu.lignes[place - 1]), true); // curseur à la fin du collage
  planifier(); // à enregistrer
  showToast(`${place} lignes collées, lues comme du Lonelog.`); // prévient
  return true;
}

// Construit la page d'une ligne : marge (liste déroulante), corps (champs) et actions.
function construireLigne(l: Ligne): HTMLElement {
  const def = typeDef(l.type); // description du type
  const rangee = el('div', undefined, `ll-ligne ll-g-${def.groupe}`); // la ligne
  rangee.dataset.id = l.id; // identifiant
  rangee.dataset.type = l.type; // type (pour le style)

  // Marge : la liste déroulante des types.
  const sel = el('select', undefined, 'll-type'); // liste
  sel.setAttribute('aria-label', 'Type de la ligne'); // nom pour les lecteurs d'écran
  sel.title = def.aide; // l'aide au survol
  for (const g of GROUPES) {
    const groupe = document.createElement('optgroup'); // groupe de types
    groupe.label = g.libelle; // titre du groupe
    for (const t of TYPES.filter((x) => x.groupe === g.id)) {
      const o = document.createElement('option'); // un type
      o.value = t.id; // identifiant
      o.textContent = t.libelle; // libellé
      groupe.append(o);
    }
    sel.append(groupe);
  }
  sel.value = l.type; // type actuel
  sel.addEventListener('change', () => changerType(l, sel.value as LigneType)); // changement de type

  // Corps : les champs selon le type.
  const corps = el('div', undefined, 'll-corps'); // zone des champs
  if (l.type === 'session') construireSession(l, corps);
  else if (estScene(l.type)) construireScene(l, corps);
  else construireTexte(l, corps);

  // Actions de la ligne.
  const actions = el('div', undefined, 'll-actions'); // boutons
  const bouton = (symbole: string, nom: string, fn: () => void): void => {
    const b = el('button', symbole, 'll-act'); // bouton
    b.type = 'button'; // pas un envoi de formulaire
    b.title = nom; // info-bulle
    b.setAttribute('aria-label', nom); // nom pour les lecteurs d'écran
    b.addEventListener('click', fn); // action
    actions.append(b);
  };
  bouton('▲', 'Monter la ligne', () => deplacer(l, -1));
  bouton('▼', 'Descendre la ligne', () => deplacer(l, 1));
  bouton('↵', 'Saut de ligne dans cette ligne', () => {
    const t = rangee.querySelector<HTMLTextAreaElement>('textarea.ll-txt'); // zone de texte
    if (!t) return; // pas de zone (session, scène)
    const a = t.selectionStart ?? t.value.length; // début de sélection
    const b = t.selectionEnd ?? a; // fin de sélection
    t.setRangeText('\n', a, b, 'end'); // insère le saut
    t.dispatchEvent(new Event('input')); // prévient le modèle
    t.focus(); // curseur
  });
  bouton('＋', 'Ajouter une ligne dessous', () => { const n = inserer(l, typeSuivant(l.type)); if (n) viser(rangeeDe(n)); });
  bouton('✕', 'Supprimer la ligne', () => retirer(l));

  rangee.append(sel, corps, actions);
  return rangee;
}

// Champs d'une ligne de session : numéro, date, durée, résumé, objectifs.
function construireSession(l: Ligne, corps: HTMLElement): void {
  const grille = el('div', undefined, 'll-session'); // grille de petits champs
  const petit = (libelle: string, valeur: string, fn: (v: string) => void, type = 'text'): void => {
    const lab = el('label', undefined, 'll-champ'); // libellé + champ
    const i = el('input'); // champ
    i.type = type; // texte ou date
    i.value = valeur; // valeur actuelle
    i.addEventListener('input', () => { fn(i.value); planifier(); }); // enregistre à la frappe
    lab.append(el('span', libelle), i);
    grille.append(lab);
  };
  petit('Session n°', l.etiq, (v) => { l.etiq = v.slice(0, 20); });
  petit('Date', l.date ?? '', (v) => { l.date = v; }, 'date');
  petit('Durée', l.duree ?? '', (v) => { l.duree = v.slice(0, 40); });
  corps.append(grille);
  corps.append(zone(l, 'Résumé de la session'));
  const obj = el('textarea', undefined, 'll-txt ll-sec'); // objectifs
  obj.rows = 1; // une ligne au départ
  obj.placeholder = 'Objectifs (facultatif)'; // indice
  obj.value = l.objectifs ?? ''; // valeur actuelle
  obj.maxLength = 2000; // limite
  obj.addEventListener('input', () => { l.objectifs = obj.value; ajuster(obj); planifier(); }); // enregistre
  corps.append(obj);
}

// Champs d'une ligne de scène : numéro et contexte.
function construireScene(l: Ligne, corps: HTMLElement): void {
  const rang = el('div', undefined, 'll-scene'); // numéro + contexte
  const num = el('input', undefined, 'll-etiq'); // numéro
  num.value = l.etiq; // valeur actuelle
  num.maxLength = 20; // limite
  num.setAttribute('aria-label', 'Numéro de la scène'); // nom pour les lecteurs d'écran
  num.addEventListener('input', () => { l.etiq = num.value.trim(); planifier(); }); // enregistre
  num.addEventListener('blur', () => { // quand on quitte le numéro, la forme de la scène suit
    const t = typeDeEtiquette(l.etiq); // forme d'après le numéro
    if (l.etiq && t !== l.type) changerType(l, t); // la liste déroulante suit
  });
  rang.append(num, zone(l, typeDef(l.type).indice));
  corps.append(rang);
}

// Zone de texte du contenu d'une ligne (liée à `l.texte`).
function zone(l: Ligne, indice: string): HTMLTextAreaElement {
  const def = typeDef(l.type); // description du type
  const t = el('textarea', undefined, 'll-txt'); // zone
  t.rows = 1; // une ligne au départ
  t.placeholder = indice; // indice
  t.value = l.texte; // valeur actuelle
  t.maxLength = MAX_TEXTE; // limite
  t.spellcheck = l.type === 'prose' || l.type === 'dialogue' || l.type === 'bloc' || l.type === 'meta' || l.type === 'consequence'; // correcteur seulement pour du vrai texte
  t.addEventListener('input', () => {
    l.texte = t.value; // modèle
    const sym = ['jeu', 'hasard', 'recit', 'meta'].includes(def.groupe) ? reconnaitreSymbole(t.value) : null; // symbole tapé au début ?
    if (sym && sym.type !== l.type) { l.texte = sym.texte; changerType(l, sym.type); return; } // la ligne change de type
    ajuster(t); // hauteur
    planifier(); // à enregistrer
  });
  t.addEventListener('keydown', (e) => {
    if (e.isComposing) return; // saisie accentuée en cours : on ne touche à rien
    const rangee = t.closest('.ll-ligne'); // ligne dans la page
    if (e.key === 'Enter' && !e.shiftKey && !e.altKey && (!def.multi || e.ctrlKey || e.metaKey)) {
      e.preventDefault(); // pas de saut de ligne : nouvelle ligne
      const n = inserer(l, typeSuivant(l.type)); // du type qui suit
      if (n) viser(rangeeDe(n)); // curseur dedans
    } else if (e.key === 'Backspace' && t.value === '' && ouvert && ouvert.lignes.length > 1) {
      e.preventDefault(); // ligne vide : on la retire
      retirer(l);
    } else if (e.key === 'ArrowUp' && t.selectionStart === 0 && t.selectionEnd === 0 && !e.shiftKey) {
      const prec = rangee?.previousElementSibling ?? null; // ligne d'avant
      if (prec) { e.preventDefault(); viser(prec, true); } // y va
    } else if (e.key === 'ArrowDown' && t.selectionStart === t.value.length && t.selectionEnd === t.value.length && !e.shiftKey) {
      const suiv = rangee?.nextElementSibling ?? null; // ligne d'après
      if (suiv) { e.preventDefault(); viser(suiv, false); } // y va
    }
  });
  t.addEventListener('paste', (e) => {
    const brut = e.clipboardData?.getData('text') ?? ''; // texte collé
    if (brut.includes('\n') && collerPlusieursLignes(l, brut)) e.preventDefault(); // plusieurs lignes : lues comme du Lonelog
  });
  return t;
}

// Champs d'une ligne ordinaire : symbole, texte, symbole de fermeture.
function construireTexte(l: Ligne, corps: HTMLElement): void {
  const def = typeDef(l.type); // description du type
  const rang = el('div', undefined, 'll-texte'); // symbole + texte
  const pre = def.avant.trim(); // symbole d'ouverture
  if (pre) rang.append(el('span', pre, 'll-pre')); // montré
  rang.append(zone(l, def.indice));
  if (def.apres) rang.append(el('span', def.apres, 'll-post')); // symbole de fermeture
  corps.append(rang);
}

// Dessine toutes les lignes du carnet ouvert.
function dessinerLignes(): void {
  const zoneLignes = byId('ll-lignes'); // conteneur
  zoneLignes.replaceChildren(); // vide
  for (const l of ouvert?.lignes ?? []) zoneLignes.append(construireLigne(l)); // une ligne par élément
  ajusterTout(zoneLignes); // hauteurs
}

// Dessine l'éditeur du carnet ouvert.
function dessinerEditeur(): void {
  const c = ouvert; // carnet courant
  if (!c) return; // rien à dessiner
  const page = byId('ll-page'); // zone de l'éditeur
  page.replaceChildren(); // vide
  const titre = el('input', undefined, 'll-titre'); // titre de l'histoire
  titre.placeholder = "Titre de l'histoire"; // indice
  titre.value = c.titre; // valeur actuelle
  titre.maxLength = 200; // limite
  titre.setAttribute('aria-label', "Titre de l'histoire"); // nom pour les lecteurs d'écran
  titre.addEventListener('input', () => { c.titre = titre.value; planifier(); }); // enregistre à la frappe
  const lignes = el('div', undefined, 'll-lignes'); // les lignes
  lignes.id = 'll-lignes'; // pour les retrouver
  const ajout = el('div', undefined, 'll-ajout'); // boutons d'ajout rapide à la fin
  const puce = (libelle: string, type: LigneType | null): void => {
    const b = el('button', libelle, 'll-puce'); // bouton
    b.type = 'button'; // pas un envoi de formulaire
    b.addEventListener('click', () => {
      const derniere = c.lignes[c.lignes.length - 1] ?? null; // dernière ligne
      const n = inserer(derniere, type ?? (derniere ? typeSuivant(derniere.type) : 'scene')); // à la fin
      if (n) viser(rangeeDe(n)); // curseur dedans
    });
    ajout.append(b);
  };
  puce('+ Scène', 'scene');
  puce('+ @ Action', 'action');
  puce('+ ? Question', 'question');
  puce('+ Narration', 'prose');
  puce('+ Ligne suivante', null);
  page.append(titre, lignes, ajout);
  dessinerLignes(); // les lignes
  majStatut("Enregistré sur l'appareil"); // état
}

// Redessine la liste ou l'éditeur, selon l'état.
function afficher(): void {
  byId('ll-list-view').hidden = ouvert !== null; // liste visible si rien d'ouvert
  byId('ll-editor').hidden = ouvert === null; // éditeur visible si un carnet est ouvert
  byId('btn-ll-fiche').hidden = ouvert === null; // actions du menu ⋮ : seulement avec un carnet ouvert
  byId('btn-ll-export').hidden = ouvert === null;
  if (ouvert) { dessinerEditeur(); byId('ll-page').scrollTop = 0; } else dessinerListe(); // le bon des deux
}

// ───────────── Fiche, export, import ─────────────

// Ouvre la fiche de campagne du carnet.
function ouvrirFiche(): void {
  const c = ouvert; // carnet courant
  if (!c) return; // rien d'ouvert
  const zoneFiche = byId('ll-fiche-champs'); // zone des champs
  zoneFiche.replaceChildren(); // vide
  for (const k of CHAMPS_META) {
    const lab = el('label', undefined, 'll-champ'); // libellé + champ
    const d = META_DEF[k]; // description du champ
    const champ = d.multi ? el('textarea') : el('input'); // une ligne ou plusieurs
    if (champ instanceof HTMLTextAreaElement) champ.rows = 3; // hauteur
    champ.value = c.meta[k]; // valeur actuelle
    champ.maxLength = 2000; // limite
    champ.addEventListener('input', () => { c.meta[k] = champ.value; planifier(); }); // enregistre à la frappe
    lab.append(el('span', d.libelle), champ);
    zoneFiche.append(lab);
  }
  openDialog('dialog-ll-fiche'); // fenêtre
}

// Nom de fichier sûr d'après le titre.
function nomDeFichier(c: Carnet, format: FormatExport): string {
  const base = c.titre.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase().slice(0, 50) || 'carnet'; // titre sans accents ni signes
  return `${base}-lonelog.${format === 'numerique' ? 'md' : 'txt'}`; // extension selon le format
}

// Recalcule le texte exporté.
function majExport(): void {
  const c = ouvert; // carnet courant
  if (!c) return; // rien d'ouvert
  byId<HTMLTextAreaElement>('ll-export-texte').value = exporter(c, formatExport); // texte
  byId('ll-export-aide').textContent = formatExport === 'numerique' // explication
    ? 'Fichier Markdown : en-tête YAML, titres, et la notation dans des blocs de code (pour Obsidian, un éditeur Markdown, un partage).'
    : 'Texte nu, comme dans un carnet papier : en-têtes écrits, aucune clôture. Pratique pour recopier à la main.';
}

// Ouvre la fenêtre d'export.
function ouvrirExport(): void {
  enregistrerMaintenant(); // le texte est à jour
  majExport(); // calcule
  openDialog('dialog-ll-export'); // fenêtre
}

// Copie le texte exporté.
async function copier(): Promise<void> {
  const t = byId<HTMLTextAreaElement>('ll-export-texte'); // zone de texte
  try {
    await navigator.clipboard.writeText(t.value); // copie moderne
    showToast('Copié.', 'ok'); // prévient
  } catch {
    t.select(); // repli : sélectionne
    showToast(document.execCommand('copy') ? 'Copié.' : 'Copie impossible : sélectionne le texte et copie-le à la main.', 'info'); // ancienne copie
  }
}

// Télécharge le texte exporté dans un fichier.
function telecharger(): void {
  const c = ouvert; // carnet courant
  if (!c) return; // rien d'ouvert
  const blob = new Blob([byId<HTMLTextAreaElement>('ll-export-texte').value], { type: 'text/plain;charset=utf-8' }); // contenu
  const url = URL.createObjectURL(blob); // adresse temporaire
  const a = el('a'); // lien de téléchargement
  a.href = url; // adresse
  a.download = nomDeFichier(c, formatExport); // nom
  document.body.append(a); // dans la page (certains navigateurs l'exigent)
  a.click(); // lance
  a.remove(); // nettoie
  window.setTimeout(() => URL.revokeObjectURL(url), 2000); // libère l'adresse
}

// Importe un fichier texte Lonelog comme nouveau carnet.
async function importer(fichier: File): Promise<void> {
  if (fichier.size > 2_000_000) { showToast('Fichier trop gros (2 Mo au plus).', 'error'); return; } // limite
  const texte = await fichier.text(); // contenu
  const lu = lireLonelog(texte); // lecture
  if (!lu.lignes.length) { showToast("Aucune ligne reconnue dans ce fichier.", 'error'); return; } // vide
  const maintenant = Date.now(); // date
  const c: Carnet = {
    id: nouvelId(), // identifiant
    titre: (lu.titre || fichier.name.replace(/\.[^.]+$/, '')).slice(0, 200), // titre du fichier, sinon son nom
    meta: lu.meta, // fiche
    lignes: lu.lignes.slice(0, MAX_LIGNES).map((l) => ({ ...l, texte: l.texte.slice(0, MAX_TEXTE) })), // lignes bornées
    creeLe: maintenant, // création
    modifieLe: maintenant, // modification
  };
  ajouterEtOuvrir(c); // ajoute et ouvre
  showToast(`${c.lignes.length} lignes importées.`, 'ok'); // prévient
}

// ───────────── Jets venus des fiches de personnage ─────────────

let captureEnAttente: CaptureLigne[] | null = null; // lignes proposées
let minuteurCapture: number | undefined; // compte à rebours de la proposition

// Cache la proposition.
function masquerCapture(): void {
  window.clearTimeout(minuteurCapture); // plus de compte à rebours
  captureEnAttente = null; // plus rien à proposer
  byId('ll-capture').hidden = true; // cache
}

// Propose d'ajouter un jet de fiche ou un résultat d'oracle au carnet.
export function proposerCapture(lignes: CaptureLigne[]): void {
  captureEnAttente = lignes; // retient
  byId('ll-capture-texte').textContent = lignes.filter((l) => l.texte.trim()).map((l) => { const d = typeDef(l.type); return `${d.avant}${l.texte}${d.apres}`; }).join('\n'); // aperçu en notation Lonelog (textContent : jamais de HTML)
  byId('ll-capture').hidden = false; // montre
  window.clearTimeout(minuteurCapture); // repart de zéro
  minuteurCapture = window.setTimeout(masquerCapture, 20000); // disparaît seule après 20 secondes
}

// Range le jet proposé dans le carnet ouvert, sinon le dernier utilisé, sinon un carnet neuf.
function ajouterJet(): void {
  const lignes = captureEnAttente; // lignes proposées
  if (!lignes?.length) return; // rien à ajouter
  const dernier = loadJson('lonelog.last'); // dernier carnet utilisé
  let c = ouvert ?? carnets.find((x) => x.id === dernier) ?? [...carnets].sort((a, b) => b.modifieLe - a.modifieLe)[0]; // où le ranger
  if (!c) { c = carnetNeuf(); carnets.unshift(c); } // aucun carnet : on en crée un
  if (c.lignes.length + lignes.length > MAX_LIGNES) { showToast('Ce carnet a atteint sa taille maximale.', 'error'); return; } // plafond
  const fin = c.lignes[c.lignes.length - 1]; // dernière ligne
  if (fin && fin.type === 'action' && !fin.texte.trim()) c.lignes.pop(); // une action vide en attente : le jet prend sa place
  c.lignes.push(...lignes.map((l) => nouvelleLigne(l.type, l.texte))); // les lignes proposées
  c.modifieLe = Date.now(); // modifié
  saveJson('lonelog.last', c.id); // dernier carnet utilisé
  enAttente = true; // à écrire
  enregistrerMaintenant(); // écrit
  masquerCapture(); // fermé
  showToast(`Ajouté au carnet « ${c.titre.trim() || 'Sans titre'} ».`, 'ok'); // prévient
}

// ───────────── Démarrage ─────────────

// Branche l'écran.
export function initLonelog(): void {
  carnets = loadCarnets(); // lit les carnets
  const dernier = loadJson('lonelog.open'); // carnet ouvert la dernière fois
  ouvert = typeof dernier === 'string' ? carnets.find((c) => c.id === dernier) ?? null : null; // le retrouve
  const nouveau = () => ajouterEtOuvrir(carnetNeuf()); // crée un carnet neuf
  byId('btn-ll-new').addEventListener('click', nouveau); // bouton du bas
  byId('btn-ll-new-empty').addEventListener('click', nouveau); // bouton de l'état vide
  byId('btn-ll-back').addEventListener('click', closeLonelog); // retour à la liste
  byId('btn-ll-oracles').addEventListener('click', () => showScreen('oracles', 'lonelog')); // accès rapide aux oracles
  byId('btn-ll-perso').addEventListener('click', () => showScreen('perso', 'lonelog')); // accès rapide à la fiche de personnage
  byId('btn-ll-capture-ok').addEventListener('click', ajouterJet); // ajoute le jet
  byId('btn-ll-capture-non').addEventListener('click', masquerCapture); // ignore
  byId('btn-ll-fiche').addEventListener('click', ouvrirFiche); // fiche
  byId('btn-ll-export').addEventListener('click', ouvrirExport); // export
  byId('btn-ll-import').addEventListener('click', () => byId<HTMLInputElement>('ll-file').click()); // choix du fichier
  byId<HTMLInputElement>('ll-file').addEventListener('change', (e) => {
    const input = e.target as HTMLInputElement; // champ fichier
    const f = input.files?.[0]; // fichier choisi
    input.value = ''; // permet de rechoisir le même
    if (f) void importer(f).catch(() => showToast('Lecture du fichier impossible.', 'error')); // importe
  });
  for (const r of Array.from(document.querySelectorAll<HTMLInputElement>('input[name="ll-format"]'))) {
    r.addEventListener('change', () => { if (r.checked) { formatExport = r.value as FormatExport; majExport(); } }); // change de format
  }
  byId('btn-ll-copy').addEventListener('click', () => void copier()); // copie
  byId('btn-ll-download').addEventListener('click', telecharger); // téléchargement
  byId('btn-ll-delete-ok').addEventListener('click', () => { supprimer(); byId<HTMLDialogElement>('dialog-ll-delete').close(); }); // confirme
  byId<HTMLDialogElement>('dialog-ll-delete').addEventListener('close', () => { aSupprimer = null; }); // annule si fermée autrement
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') enregistrerMaintenant(); }); // rien ne se perd quand l'app passe en arrière-plan
  window.addEventListener('pagehide', enregistrerMaintenant); // ni quand elle se ferme
  onScreenShown('lonelog', afficher); // dessine quand l'écran apparaît
}
