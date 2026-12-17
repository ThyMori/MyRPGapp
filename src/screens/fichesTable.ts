// Les fiches de personnages posées sur la table : dessin (la vraie feuille, éditable), menu radial (appui long), puis édition (déplacement, redimensionnement).
// Une fiche posée est VERROUILLÉE par défaut : la toucher ailleurs que sur un champ déplace la table ; toucher un champ l'édite. Seul l'appui long (menu radial › Placer) la déplace.
// Elle montre la même donnée que le volet (src/state/pjAnneau.ts) : aucune copie.
import { ficheDe, bibliotheque, enregistrerFiche, remplacerBibliotheque, surChangement } from '../state/pjAnneau'; // bibliothèque partagée
import { FICHE_L, deplacerFiche, garderExistantes, hauteurFiche, ordreFiche, pincerFiche, poserFiche, redimensionnerFiche, retirerFiche, type ObjetFiche } from '../table/fiches'; // données des fiches posées
import type { EtatTable } from '../table/etat'; // état de la table
import { assezGrand, type Rect } from '../table/vueSur'; // rectangle du canevas, seuil de surface
import { versCanevas } from '../table/vue'; // géométrie de la vue
import { brancherDepot, type Glissee } from '../ui/pontCartes'; // glisser depuis le volet
import { ouvrirRadial, radialOuvert, type EntreeRadial } from '../ui/menuRadial'; // menu radial
import { armerAppuiLong } from '../ui/appuiLong'; // appui long
import { creerFeuille, ouvrirFiche, type FeuilleAnneau } from '../ui/ficheAnneau'; // la feuille et la fiche en grand
import { showToast } from '../ui/toast'; // messages

// Ce que la table fournit.
export interface FournituresFiches {
  table: HTMLElement; // zone de la table
  monde: HTMLElement; // repère du canevas
  etat: EtatTable; // état (les fiches y sont)
  sauver: () => void; // sauvegarde différée
  zExtremes: () => { min: number; max: number }; // plus petit et plus grand z de tous les objets (cartes et fiches)
  cadrer: (r: Rect) => void; // zoome la vue sur un rectangle
}

// Ce que rend le module.
export interface FichesTable {
  redessiner: () => void; // la vue a changé : replace les poignées
  deselectionner: () => void; // clic dans le vide
}

// Un objet dessiné.
interface Dessin {
  el: HTMLElement; // conteneur (position et taille)
  feuille: FeuilleAnneau | null; // la feuille vivante
  source: string; // identité pour la bibliothèque (ne pas se redessiner soi-même)
  edition: HTMLElement | null; // calque d'édition (déplacer, redimensionner)
  fin: HTMLElement | null; // bouton « terminer »
  grip: HTMLElement | null; // poignée de redimensionnement
}

const INTERACTIF = 'input, textarea, button, select, .fp-aide, .fp-menu, .fp-bulle, .fp-option'; // ce qui reçoit le doigt sans déplacer la table

export function initFiches(f: FournituresFiches): FichesTable {
  const { table, monde, etat } = f; // raccourcis
  const dessins = new Map<string, Dessin>(); // id → dessin
  let choisi: string | null = null; // fiche en édition (null = toutes verrouillées)

  const trouver = (id: string | null): ObjetFiche | undefined => (id === null ? undefined : etat.fiches.find((o) => o.id === id)); // l'objet
  const remplacer = (n: ObjetFiche): void => { etat.fiches = etat.fiches.map((o) => (o.id === n.id ? n : o)); }; // met à jour un objet
  const zoom = (): number => etat.vue.zoom; // zoom courant

  // Place le conteneur et réduit la feuille à sa taille.
  const placer = (o: ObjetFiche, d: Dessin): void => {
    const h = hauteurFiche(o); // hauteur affichée
    d.el.style.cssText = `left:${o.x}px;top:${o.y}px;width:${o.w}px;height:${h}px;z-index:${o.z}`; // place (le repère du monde est déjà zoomé)
    if (d.feuille) { d.feuille.feuille.style.transform = `scale(${o.w / FICHE_L})`; d.feuille.feuille.style.transformOrigin = '0 0'; } // la feuille (1100 unités) remplit la largeur
    const z = zoom(); // les boutons gardent la même taille à l'écran
    const t = table.getBoundingClientRect(); const utile = assezGrand({ w: o.w, h: h }, z, t.width, t.height); // la fiche prend-elle au moins 75 % de la table ?
    d.el.classList.toggle('fiche-inactive', !utile); // trop petite : tout est inactif (infobulles, + et −, états, jets)
    d.el.title = utile ? '' : 'Double-clic : zoomer pour utiliser la fiche';
    if (d.feuille) d.feuille.feuille.inert = !utile; // pas de focus clavier non plus
    d.el.classList.toggle('en-edition', o.id === choisi); // marque
    if (d.edition) {
      d.el.style.outline = o.id === choisi ? `${2 / z}px solid var(--accent)` : ''; // cadre de sélection
      if (d.fin) { d.fin.style.cssText = `width:${44 / z}px;height:${44 / z}px;font-size:${22 / z}px;right:${8 / z}px;top:${8 / z}px;border-width:${2 / z}px`; }
      if (d.grip) { d.grip.style.cssText = `width:${44 / z}px;height:${44 / z}px;font-size:${24 / z}px;right:0;bottom:0`; }
    } else d.el.style.outline = ''; // pas de cadre
  };

  // (Re)construit la feuille d'une fiche posée depuis la bibliothèque.
  const construire = (o: ObjetFiche, d: Dessin): void => {
    d.feuille?.fermer(false); // ancienne feuille retirée sans réécrire
    d.feuille?.feuille.remove();
    const fiche = ficheDe(o.persoId); // le personnage
    if (!fiche) { d.feuille = null; return; } // disparu : sera retiré
    const m = creerFeuille({
      fiche, verrou: true, enregistrer: (x) => { enregistrerFiche(x, d.source); }, // même donnée que le volet ; sur la table seuls Endurance, Espoir et les états se changent
      echelle: () => ((trouver(o.id)?.w ?? o.w) / FICHE_L) * zoom(), // échelle à l'écran (bulles et menus lisibles)
    });
    d.feuille = m; d.el.prepend(m.feuille); // sous le calque d'édition
    placer(o, d); // réduit à la taille
    m.demarrer(); // tailles de police et valeurs calculées
    void document.fonts?.ready.then(() => m.demarrer()); // refait quand la police manuscrite est chargée
  };

  // Entrées du menu radial d'une fiche.
  const entrees = (id: string): EntreeRadial[] => {
    const o = trouver(id); // la fiche
    if (!o) return []; // disparue
    const edition = choisi === id; // déjà en édition ?
    const l: EntreeRadial[] = [];
    if (edition) l.push({ libelle: 'Terminer', signe: '✓', action: () => choisir(null) }); // quitte l'édition
    else l.push({ libelle: 'Placer', signe: '✥', action: () => choisir(id) }); // déplacer, redimensionner
    l.push({ libelle: 'Plein écran', signe: '⤢', action: () => f.cadrer({ x: o.x, y: o.y, w: o.w, h: hauteurFiche(o) }) }); // zoome sur la fiche
    l.push({ libelle: 'Éditer', signe: '✎', action: () => { const fi = ficheDe(o.persoId); if (fi) void ouvrirFiche({ fiche: fi, enregistrer: (x) => { enregistrerFiche(x, 'dialogue'); } }); } }); // la boîte plein écran
    l.push({ libelle: 'Devant', signe: '▲', action: () => { etat.fiches = ordreFiche(etat.fiches, id, f.zExtremes().max + 1); modifie(); } });
    l.push({ libelle: 'Derrière', signe: '▼', action: () => { etat.fiches = ordreFiche(etat.fiches, id, f.zExtremes().min - 1); modifie(); } });
    l.push({ libelle: 'Retirer', signe: '🗑', danger: true, action: () => { etat.fiches = retirerFiche(etat.fiches, id); if (choisi === id) choisi = null; modifie(); } }); // le personnage reste dans le volet
    return l; // les boutons
  };

  // Calque d'édition : un doigt déplace, deux doigts redimensionnent ; poignée en bas à droite ; ✓ pour terminer.
  const creerEdition = (id: string, d: Dessin): void => {
    const calque = document.createElement('div'); // calque qui recouvre la feuille (elle n'est plus touchable pendant l'édition)
    calque.className = 'fiche-edition';
    const fin = document.createElement('button'); fin.type = 'button'; fin.className = 'fiche-fin'; fin.textContent = '✓'; fin.setAttribute('aria-label', 'Terminer la modification');
    const grip = document.createElement('div'); grip.className = 'fiche-grip'; grip.textContent = '◢'; grip.setAttribute('aria-label', 'Redimensionner');
    calque.append(fin, grip); d.el.append(calque); d.edition = calque; d.fin = fin; d.grip = grip;
    fin.addEventListener('pointerdown', (e) => e.stopPropagation()); fin.addEventListener('click', () => choisir(null));
    const pos = (e: PointerEvent): { x: number; y: number } => { const r = table.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }; // position dans la table
    const doigts = new Map<number, { x: number; y: number }>(); // doigts posés (écran)
    let depart: { o: ObjetFiche; p: { x: number; y: number }; d: number } | null = null; // état au début du geste
    const commencer = (): void => {
      const o = trouver(id); const [a, b] = [...doigts.values()]; // l'objet, les doigts
      depart = o && a ? { o, p: a, d: b ? Math.hypot(b.x - a.x, b.y - a.y) : 0 } : null; // point de départ
    };
    const maj = (n: ObjetFiche): void => { remplacer({ ...n, z: trouver(id)?.z ?? n.z }); const o = trouver(id); if (o) placer(o, d); f.sauver(); }; // applique et sauve
    calque.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target === grip) return; // la poignée a son propre geste
      e.stopPropagation(); calque.setPointerCapture(e.pointerId); doigts.set(e.pointerId, pos(e)); commencer(); // un ou deux doigts
    });
    calque.addEventListener('pointermove', (e) => {
      if (!doigts.has(e.pointerId) || !depart) return;
      doigts.set(e.pointerId, pos(e)); // nouvelle position
      if (doigts.size >= 2 && depart.d > 1) { const [a, b] = [...doigts.values()]; maj(pincerFiche(depart.o, Math.hypot(b.x - a.x, b.y - a.y) / depart.d)); } // pincement
      else { const [a] = [...doigts.values()]; maj(deplacerFiche(depart.o, (a.x - depart.p.x) / zoom(), (a.y - depart.p.y) / zoom())); } // glisse
    });
    const lever = (e: PointerEvent): void => { doigts.delete(e.pointerId); commencer(); }; // levé : s'il reste un doigt, il reprend
    calque.addEventListener('pointerup', lever); calque.addEventListener('pointercancel', lever);
    // Poignée : redimensionne en gardant le coin haut gauche.
    let g: { o: ObjetFiche; x: number; y: number } | null = null;
    grip.addEventListener('pointerdown', (e) => { const o = trouver(id); if (!o || e.button !== 0) return; e.stopPropagation(); grip.setPointerCapture(e.pointerId); g = { o, x: e.clientX, y: e.clientY }; });
    grip.addEventListener('pointermove', (e) => { if (g) maj(redimensionnerFiche(g.o, (e.clientX - g.x) / zoom(), (e.clientY - g.y) / zoom())); });
    const finGrip = (): void => { g = null; }; grip.addEventListener('pointerup', finGrip); grip.addEventListener('pointercancel', finGrip);
  };

  // Crée le dessin d'une fiche posée.
  const creer = (o: ObjetFiche): Dessin => {
    const el = document.createElement('div'); // conteneur
    el.className = 'objet-fiche'; el.dataset.objetId = o.id; el.dataset.objetType = 'fiche'; // pour le double-clic de la table
    monde.append(el); // sur la table
    const d: Dessin = { el, feuille: null, source: `table:${o.id}`, edition: null, fin: null, grip: null }; // dessin
    el.addEventListener('pointerdown', (e) => {
      if (e.target instanceof Element && e.target.closest(INTERACTIF)) { e.stopPropagation(); return; } // un champ : on l'édite, la table ne bouge pas
      if (e.button === 0) armerAppuiLong(e, (x, y, pid) => ouvrirRadial(table, x, y, entrees(o.id), pid)); // appui long : menu autour du doigt (la table peut encore se déplacer avant)
    });
    el.addEventListener('contextmenu', (e) => { // clic droit ou appui long natif : menu radial
      if (e.target instanceof Element && e.target.closest('input, textarea')) return; // menu du navigateur dans un champ (copier/coller)
      e.preventDefault(); if (!radialOuvert()) ouvrirRadial(table, e.clientX, e.clientY, entrees(o.id));
    });
    el.addEventListener('focusin', () => { el.classList.add('actif'); }); // la fiche qu'on remplit passe devant (ses menus restent visibles)
    el.addEventListener('focusout', () => { el.classList.remove('actif'); });
    return d;
  };

  // Met tout d'accord avec les données.
  const synchroniser = (): void => {
    const ids = new Set(etat.fiches.map((o) => o.id)); // fiches existantes
    for (const [id, d] of dessins) if (!ids.has(id)) { d.feuille?.fermer(false); d.el.remove(); dessins.delete(id); } // dessins sans objet
    for (const o of etat.fiches) {
      let d = dessins.get(o.id); // dessin existant
      if (!d) { d = creer(o); dessins.set(o.id, d); construire(o, d); } // nouveau
      else placer(o, d); // simple replacement
      if (o.id === choisi && !d.edition) creerEdition(o.id, d); // calque d'édition
      if (o.id !== choisi && d.edition) { d.edition.remove(); d.edition = d.fin = d.grip = null; } // plus d'édition
      placer(o, d); // tailles des boutons
    }
    if (choisi !== null && !ids.has(choisi)) choisi = null; // la sélection a disparu
  };
  const modifie = (): void => { synchroniser(); f.sauver(); }; // après un changement des données
  const choisir = (id: string | null): void => { if (choisi === id) return; choisi = id; synchroniser(); }; // sélection

  // Fiche lâchée depuis le volet : posée au point de dépôt.
  brancherDepot((c: Glissee, clientX: number, clientY: number) => {
    if (!('fiche' in c)) return; // une carte : un autre module
    const r = table.getBoundingClientRect(); const v = etat.vue; // table et vue
    const centre = versCanevas(v, clientX - r.left, clientY - r.top); // point du canevas sous le doigt
    const avant = etat.fiches.length; // nombre avant
    etat.fiches = poserFiche(etat.fiches, crypto.randomUUID(), c.fiche.persoId, centre, r.width / v.zoom, f.zExtremes().max); // pose
    if (etat.fiches.length === avant) { showToast('Trop de fiches sur la table.', 'error'); return; } // plafond
    // la fiche reste verrouillée : on peut la remplir tout de suite (Placer au menu radial pour la déplacer)
    modifie(); // dessine et sauve
  });

  // Un autre écran a changé un personnage : on redessine les fiches posées (sauf celle qui vient d'écrire) ; un personnage supprimé disparaît.
  surChangement((source) => {
    const restantes = garderExistantes(etat.fiches, new Set(bibliotheque().fiches.map((x) => x.id))); // sans les personnages supprimés
    if (restantes.length !== etat.fiches.length) { etat.fiches = restantes; modifie(); } // retire
    for (const [id, d] of dessins) { const o = trouver(id); if (o && source !== d.source) construire(o, d); } // met à jour les autres copies
  });

  // Clavier : Échap quitte l'édition.
  document.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement | null; // où on tape
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return; // on écrit : ne pas toucher
    if (document.querySelector('dialog[open]')) return; // une boîte est ouverte
    if (e.key === 'Escape' && choisi) choisir(null); // quitte
  });

  // Les personnages supprimés pendant que le jeu était fermé : on les retire au démarrage.
  etat.fiches = garderExistantes(etat.fiches, new Set(bibliotheque().fiches.map((x) => x.id)));
  void remplacerBibliotheque; // (la bibliothèque n'est écrite que par le volet et les fiches elles-mêmes)
  synchroniser(); // premier dessin
  return { redessiner: () => { for (const o of etat.fiches) { const d = dessins.get(o.id); if (d) placer(o, d); } }, deselectionner: () => choisir(null) };
}
