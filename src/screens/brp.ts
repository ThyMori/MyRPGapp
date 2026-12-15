// Écran « Personnages » de GodHorizon : liste des fiches BRP et éditeur. Tout est gardé sur l'appareil, enregistrement automatique.
import { bonusDegats, issue, LIBELLES, lignes, ppMax, progresser, pvMax, reussi } from '../brp/derive'; // calculs
import { CARACS, CARAC_MAX, CARAC_MIN, FAMILLES, type BrpChar } from '../brp/model'; // modèle
import { neuve, sanitizeBrp } from '../brp/sanitize'; // fiche neuve
import { dansLaBoite, nomDeCopie } from '../boite/marques'; // PNJ et photocopies
import { cryptoRng } from '../rules/rng'; // tirage sûr
import { loadBrp, saveBrp } from '../state/brp'; // stockage
import { loadJson, saveJson } from '../state/storage'; // dernière fiche ouverte
import { byId } from '../ui/dom'; // éléments
import { onScreenShown } from '../ui/nav'; // navigation
import { showToast } from '../ui/toast'; // messages
import { captureJet, jetBrp } from '../lonelog/capture'; // texte Lonelog d'un jet
import { obtenirD100 } from '../ui/d100'; // d100 lancé par l'app ou tapé
import { proposerCapture } from './lonelog'; // propose d'ajouter le jet au carnet

let liste: BrpChar[] = []; // toutes les fiches
let ouvert: BrpChar | null = null; // fiche en cours d'édition (null = la liste)
let dernierJet = ''; // phrase du dernier jet, gardée pendant l'édition

// Les fiches en mémoire (partagées avec l'écran « Fiche personnage » du Lonelog : une seule copie, jamais de version périmée).
export function brpListe(): BrpChar[] {
  return liste; // la liste vivante
}

// Enregistre les fiches (appelé par l'écran « Fiche personnage » après une modification).
export function brpEnregistrer(): void {
  enregistrer(); // écrit
}

// Bascule une fiche entre PJ et PNJ. Rend le nouvel état.
export function brpBasculerPnj(id: string): boolean {
  const c = liste.find((x) => x.id === id); // la fiche
  if (!c) return false; // supprimée
  if (c.pnj) delete c.pnj; else c.pnj = true; // bascule
  enregistrer(); // garde
  return c.pnj === true;
}

// Photocopie d'un PNJ : une vraie fiche indépendante (« Nom #n ») qui ne vit que sur la table. Rend son identifiant.
export function brpPhotocopier(id: string): string | null {
  const o = liste.find((x) => x.id === id); // l'original
  if (!o) return null; // supprimé
  const nom = nomDeCopie(o.nom, liste.filter((x) => x.copieDe === o.id).map((x) => x.nom)); // « Nom #n »
  const c = sanitizeBrp({ ...structuredClone(o), id: nouvelId(), nom, pnj: true, copie: true, copieDe: o.id, creeLe: Date.now() }, 'b?'); // copie remise en ordre
  liste.unshift(c); // gardée
  enregistrer(); // écrit
  return c.id;
}

// Retire une photocopie dont la carte a quitté la table (jamais un original).
export function brpRetirerCopie(id: string): void {
  const c = liste.find((x) => x.id === id); // la fiche
  if (!c?.copie) return; // jamais un original
  liste = liste.filter((x) => x.id !== id); // retire
  if (ouvert === c) { ouvert = null; saveJson('brp.open', null); } // éditeur fermé
  enregistrer(); // écrit
}

// Ouvre une fiche dans l'éditeur complet (l'écran doit ensuite être affiché par l'appelant).
export function brpOuvrir(c: BrpChar): void {
  ouvert = c; // fiche courante
  saveJson('brp.open', c.id); // mémorise
  dernierJet = ''; // pas de jet affiché
}

// Une fiche est-elle ouverte ? (utilisé par le bouton Retour)
export function isBrpOpen(): boolean {
  return ouvert !== null; // état courant
}

// Ferme la fiche et revient à la liste.
export function closeBrp(): void {
  ouvert = null; // plus de fiche ouverte
  saveJson('brp.open', null); // oublie la fiche ouverte
  afficher(); // redessine
}

// Enregistre tout de suite ; prévient si le stockage refuse.
function enregistrer(): void {
  if (!saveBrp(liste)) showToast("Impossible d'enregistrer : le stockage de l'appareil est plein ou bloqué.", 'error'); // dit quoi faire
}

// Crée un élément avec du texte (toujours en textContent, jamais d'innerHTML).
function el<K extends keyof HTMLElementTagNameMap>(tag: K, texte?: string, classe?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag); // nouvel élément
  if (texte !== undefined) e.textContent = texte; // texte sûr
  if (classe) e.className = classe; // classe CSS
  return e;
}

// Champ numérique : appelle `fn` avec la valeur quand on la change.
function nombre(valeur: number, min: number, max: number, fn: (v: number) => void, label: string): HTMLInputElement {
  const i = el('input', undefined, 'brp-num'); // champ
  i.type = 'number'; // clavier numérique
  i.inputMode = 'numeric'; // clavier numérique sur téléphone
  i.min = String(min); // borne basse
  i.max = String(max); // borne haute
  i.value = String(valeur); // valeur actuelle
  i.setAttribute('aria-label', label); // nom pour les lecteurs d'écran
  i.addEventListener('change', () => { const v = Number(i.value); if (Number.isFinite(v)) fn(Math.min(max, Math.max(min, Math.round(v)))); }); // valeur bornée
  return i;
}

// Champ texte.
function champ(valeur: string, fn: (v: string) => void, label: string, multi = false): HTMLInputElement | HTMLTextAreaElement {
  const i = multi ? el('textarea', undefined, 'brp-txt') : el('input', undefined, 'brp-txt'); // une ligne ou plusieurs
  i.value = valeur; // valeur actuelle
  i.setAttribute('aria-label', label); // nom pour les lecteurs d'écran
  i.addEventListener('change', () => fn(i.value)); // enregistre à la sortie du champ
  return i;
}

// Modifie la fiche ouverte, enregistre et redessine l'éditeur en gardant la position.
function modifier(fn: (c: BrpChar) => void): void {
  if (!ouvert) return; // rien d'ouvert
  fn(ouvert); // applique la modification
  enregistrer(); // sauvegarde
  const haut = byId('brp-sheet').scrollTop; // position avant
  dessinerFiche(); // redessine
  byId('brp-sheet').scrollTop = haut; // même position après
}

// Lance un d100 contre une compétence ; une réussite coche la compétence pour la progression.
// Le dé est tiré ici (hasard cryptographique) ; les deux d10 en 3D ne font que l'animer, et le résultat s'affiche à leur arrivée.
export function lancer(c: BrpChar, id: string, nom: string, total: number, perso: boolean, apres?: () => void): void {
  void obtenirD100(`${nom} (${total} %)`).then((de) => { // dé 3D tiré par l'appareil, ou tapé par la personne (dés réels)
    if (de === null) return; // annulé
    const i = issue(de, total); // issue
    dernierJet = `${nom} : d100 = ${de} pour ${total} % → ${LIBELLES[i]}`; // phrase
    showToast(dernierJet, reussi(i) ? 'ok' : 'error'); // annonce
    if (reussi(i)) {
      if (perso) { const p = c.perso.find((x) => x.id === id); if (p) p.coche = true; } // coche une compétence perso
      else c.comps[id] = { ajout: c.comps[id]?.ajout ?? 0, coche: true }; // coche une compétence de la liste
    }
    if (ouvert === c) modifier(() => undefined); // enregistre et redessine (si la fiche est encore ouverte)
    else enregistrer(); // sinon : enregistre seulement
    apres?.(); // prévient l'appelant (écran rapide : il se redessine)
    proposerCapture(captureJet(jetBrp(nom, de, total, LIBELLES[i]))); // propose d'ajouter le jet au carnet Lonelog
  });
}

// Dessine l'éditeur de la fiche ouverte.
function dessinerFiche(): void {
  const c = ouvert; // fiche courante
  if (!c) return; // rien à dessiner
  const zone = byId('brp-sheet'); // zone de l'éditeur
  zone.replaceChildren(); // vide

  if (dernierJet) zone.append(el('p', dernierJet, 'brp-jet')); // dernier jet

  // Identité.
  const id = el('section', undefined, 'brp-sec'); // section
  id.append(el('h3', 'Personnage'));
  const g = el('div', undefined, 'brp-grid'); // grille de champs
  for (const [lib, val, fn] of [['Nom', c.nom, (v: string) => { c.nom = v; }], ['Métier d’avant', c.profession, (v: string) => { c.profession = v; }], ['Âge', c.age, (v: string) => { c.age = v; }]] as [string, string, (v: string) => void][]) {
    const l = el('label', undefined, 'brp-champ'); // libellé + champ
    l.append(el('span', lib), champ(val, (v) => modifier(() => fn(v)), lib)); // les deux
    g.append(l);
  }
  id.append(g);
  zone.append(id);

  // Caractéristiques.
  const ca = el('section', undefined, 'brp-sec'); // section
  ca.append(el('h3', 'Caractéristiques'));
  const gc = el('div', undefined, 'brp-carac'); // grille des caractéristiques
  for (const x of CARACS) {
    const l = el('label', undefined, 'brp-champ'); // libellé + champ
    l.append(el('span', `${x.court} · ${x.label}`), nombre(c.caracs[x.id], CARAC_MIN, CARAC_MAX, (v) => modifier(() => { c.caracs[x.id] = v; }), x.label)); // les deux
    gc.append(l);
  }
  ca.append(gc);
  zone.append(ca);

  // Valeurs dérivées et points actuels.
  const de = el('section', undefined, 'brp-sec'); // section
  de.append(el('h3', 'Santé et pouvoir'));
  const gd = el('div', undefined, 'brp-grid'); // grille
  const lpv = el('label', undefined, 'brp-champ'); // points de vie
  lpv.append(el('span', `Points de vie (sur ${pvMax(c)})`), nombre(c.pvActuels, -20, pvMax(c), (v) => modifier(() => { c.pvActuels = v; }), 'Points de vie actuels'));
  const lpp = el('label', undefined, 'brp-champ'); // points de pouvoir
  lpp.append(el('span', `Points de pouvoir (sur ${ppMax(c)})`), nombre(c.ppActuels, 0, ppMax(c), (v) => modifier(() => { c.ppActuels = v; }), 'Points de pouvoir actuels'));
  gd.append(lpv, lpp);
  de.append(gd, el('p', `Bonus aux dégâts : ${bonusDegats(c)} · Déplacement : 8`, 'brp-aide'));
  zone.append(de);

  // Compétences par rubrique.
  const toutes = lignes(c); // toutes les lignes
  const co = el('section', undefined, 'brp-sec'); // section
  co.append(el('h3', 'Compétences'));
  co.append(el('p', 'Touche un nom pour lancer le d100. Une réussite coche la compétence pour la progression de la veillée.', 'brp-aide'));
  for (const f of FAMILLES) {
    const lf = toutes.filter((l) => l.famille === f); // lignes de la rubrique
    if (!lf.length) continue; // rubrique vide
    co.append(el('h4', f));
    for (const l of lf) {
      const r = el('div', undefined, 'brp-comp'); // une ligne
      const b = el('button', l.label, 'brp-nom'); // nom = lancer
      b.type = 'button'; // pas un envoi de formulaire
      b.addEventListener('click', () => lancer(c, l.id, l.label, l.total, l.perso)); // jet
      const base = el('span', `base ${l.base}`, 'brp-base'); // chance de base
      const aj = nombre(l.ajout, -99, 99, (v) => modifier(() => { if (l.perso) { const p = c.perso.find((x) => x.id === l.id); if (p) p.ajout = v; } else c.comps[l.id] = { ajout: v, coche: l.coche }; }), `${l.label} : points ajoutés`); // ajout
      const tot = el('strong', `${l.total} %`, 'brp-total'); // total
      const k = el('input', undefined, 'brp-coche'); // case progression
      k.type = 'checkbox'; // case
      k.checked = l.coche; // état
      k.setAttribute('aria-label', `${l.label} : à améliorer`); // nom pour les lecteurs d'écran
      k.addEventListener('change', () => modifier(() => { if (l.perso) { const p = c.perso.find((x) => x.id === l.id); if (p) p.coche = k.checked; } else c.comps[l.id] = { ajout: l.ajout, coche: k.checked }; })); // coche
      r.append(b, base, aj, tot, k);
      co.append(r);
    }
  }
  zone.append(co);

  // Ajouter une compétence.
  const aj = el('section', undefined, 'brp-sec'); // section
  aj.append(el('h3', 'Ajouter une compétence'));
  const nom = el('input', undefined, 'brp-txt'); // nom
  nom.placeholder = 'Nom (par ex. Art : peinture)';
  const bas = el('input', undefined, 'brp-num'); // base
  bas.type = 'number'; bas.min = '0'; bas.max = '100'; bas.value = '5'; bas.setAttribute('aria-label', 'Chance de base');
  const fam = el('select', undefined, 'brp-txt'); // rubrique
  for (const f of FAMILLES) fam.append(new Option(f, f)); // une option par rubrique
  const ok = el('button', 'Ajouter', 'btn'); // bouton
  ok.type = 'button';
  ok.addEventListener('click', () => {
    const n = nom.value.trim(); // nom saisi
    if (!n) { showToast('Donne un nom à la compétence.', 'error'); return; } // refuse sans nom
    modifier(() => { c.perso.push({ id: `p${Date.now().toString(36)}`, label: n.slice(0, 60), base: Math.min(100, Math.max(0, Math.round(Number(bas.value) || 0))), famille: fam.value, ajout: 0, coche: false }); }); // ajoute
  });
  const ga = el('div', undefined, 'brp-grid'); // grille
  ga.append(nom, bas, fam, ok);
  aj.append(ga);
  zone.append(aj);

  // Veillée : progression.
  const ve = el('section', undefined, 'brp-sec'); // section
  ve.append(el('h3', 'Veillée'));
  ve.append(el('p', 'Pour chaque compétence cochée : d100 ; au-dessus de la chance (ou 96 et plus), elle gagne 1d6 points (1d3 à partir de 75 %). Les coches sont ensuite effacées.', 'brp-aide'));
  const bv = el('button', 'Lancer la progression', 'btn btn-primary'); // bouton
  bv.type = 'button';
  bv.addEventListener('click', () => {
    const r = progresser(c, cryptoRng); // progression tirée par l'appareil
    if (!r.resultats.length) { showToast('Aucune compétence cochée.'); return; } // rien à faire
    modifier(() => { Object.assign(c, r.fiche); }); // applique
    dernierJet = r.resultats.map((x) => `${x.label} : d100 = ${x.de}${x.gain ? `, +${x.gain}` : ', rien'}`).join(' · '); // compte rendu
    dessinerFiche(); // l'affiche
  });
  ve.append(bv);
  zone.append(ve);

  // Notes.
  const no = el('section', undefined, 'brp-sec'); // section
  no.append(el('h3', 'Notes'));
  no.append(champ(c.notes, (v) => modifier(() => { c.notes = v; }), 'Notes', true));
  zone.append(no);
}

// Redessine la liste ou l'éditeur, selon l'état.
function afficher(): void {
  byId('brp-list-view').hidden = ouvert !== null; // liste visible si rien d'ouvert
  byId('brp-editor').hidden = ouvert === null; // éditeur visible si une fiche est ouverte
  if (ouvert) { dessinerFiche(); return; } // éditeur
  const ul = byId('brp-list'); // liste
  ul.replaceChildren(); // vide
  const visibles = liste.filter((c) => dansLaBoite(c)); // les photocopies restent sur la table
  byId('brp-empty').hidden = visibles.length > 0; // message si aucune fiche
  for (const c of visibles) {
    const li = el('li', undefined, 'brp-carte'); // carte
    const b = el('button', undefined, 'arch-item'); // bouton d'ouverture
    b.type = 'button';
    b.append(el('span', c.nom || 'Sans nom', 'arch-item-titre'), el('span', `${c.profession || 'Métier ?'} · PV ${c.pvActuels}/${pvMax(c)}`, 'arch-item-src'));
    b.addEventListener('click', () => { ouvert = c; saveJson('brp.open', c.id); dernierJet = ''; afficher(); }); // ouvre
    const dup = el('button', 'Dupliquer', 'btn'); // dupliquer
    dup.type = 'button';
    dup.addEventListener('click', () => { liste.unshift({ ...structuredClone(c), id: nouvelId(), nom: `${c.nom || 'Sans nom'} (copie)`, creeLe: Date.now() }); enregistrer(); afficher(); });
    const sup = el('button', 'Supprimer', 'btn'); // supprimer
    sup.type = 'button';
    sup.addEventListener('click', () => { if (sup.dataset.sur === '1') { liste = liste.filter((x) => x.id !== c.id); enregistrer(); afficher(); } else { sup.dataset.sur = '1'; sup.textContent = 'Confirmer ?'; } }); // deux appuis
    const actions = el('div', undefined, 'brp-actions'); // boutons de la carte
    actions.append(dup, sup);
    li.append(b, actions);
    ul.append(li);
  }
}

// Identifiant unique d'une fiche.
function nouvelId(): string {
  return `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`; // date + hasard
}

// Crée une fiche et l'ouvre.
function creer(): void {
  const c = neuve(nouvelId()); // fiche neuve
  liste.unshift(c); // en tête de liste
  enregistrer(); // sauvegarde
  ouvert = c; // l'ouvre
  saveJson('brp.open', c.id); // mémorise
  dernierJet = ''; // pas de jet
  afficher(); // dessine
}

// Démarre l'écran.
export function initBrp(): void {
  liste = loadBrp(); // fiches enregistrées
  byId('btn-brp-new').addEventListener('click', creer); // « Nouveau personnage »
  byId('btn-brp-new-empty').addEventListener('click', creer); // même action depuis l'état vide
  byId('btn-brp-back').addEventListener('click', closeBrp); // retour à la liste
  window.addEventListener('pagehide', enregistrer); // rien ne se perd si l'app est fermée
  document.addEventListener('visibilitychange', () => { if (document.hidden) enregistrer(); }); // ni en arrière-plan
  const id = loadJson('brp.open'); // dernière fiche ouverte
  ouvert = typeof id === 'string' ? liste.find((c) => c.id === id) ?? null : null; // si elle n'existe plus : la liste
  onScreenShown('fiche', afficher); // redessine à chaque affichage
  afficher();
}
