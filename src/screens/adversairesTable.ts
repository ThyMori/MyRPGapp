// Les adversaires / PNJ posés sur la table : chaque pose est une PHOTOCOPIE (« Orque #1 », « Orque #2 »…) de la fiche du menu, avec ses propres points de vie et son moral.
// Même règles que les fiches de personnages : verrouillée (seuls Endurance et moral actuels bougent), appui long = menu radial, double-clic = cadrage.
import { adversaireDe, bibliothequePnj, enregistrerAdversaire, remplacerBibliothequePnj, surChangementPnj } from '../state/pnjAnneau'; // bibliothèque partagée
import { FICHE_L, deplacerFiche, hauteurFiche, ordreFiche, pincerFiche, redimensionnerFiche, retirerFiche } from '../table/fiches'; // géométrie commune aux feuilles
import { garderAdversairesExistants, poserAdversaire, type ObjetAdversaire } from '../table/adversaires'; // données des adversaires posés
import { garderCopiesPosees, photocopierAdv } from '../pj/adversaire'; // photocopies
import type { EtatTable } from '../table/etat'; // état de la table
import { assezGrand, type Rect } from '../table/vueSur'; // rectangle du canevas, seuil de surface
import { versCanevas } from '../table/vue'; // géométrie de la vue
import { brancherDepot, type Glissee } from '../ui/pontCartes'; // glisser depuis le volet
import { ouvrirRadial, radialOuvert, type EntreeRadial } from '../ui/menuRadial'; // menu radial
import { armerAppuiLong } from '../ui/appuiLong'; // appui long
import { creerFeuilleAdversaire, ouvrirAdversaire, type FeuilleAdversaire } from '../ui/ficheAdversaire'; // la feuille et la fiche en grand
import { showToast } from '../ui/toast'; // messages

// Ce que la table fournit.
export interface FournituresAdversaires {
  table: HTMLElement; // zone de la table
  monde: HTMLElement; // repère du canevas
  etat: EtatTable; // état (les adversaires y sont)
  sauver: () => void; // sauvegarde différée
  zExtremes: () => { min: number; max: number }; // plus petit et plus grand z de tous les objets
  cadrer: (r: Rect) => void; // zoome la vue sur un rectangle
}

// Ce que rend le module.
export interface AdversairesTable {
  voir: (copieId: string) => boolean; // cadre l'adversaire posé (faux s'il n'est pas sur la table)
  redessiner: () => void; // la vue a changé : replace les poignées
  deselectionner: () => void; // clic dans le vide
}

// Un objet dessiné.
interface Dessin {
  el: HTMLElement; // conteneur (position et taille)
  feuille: FeuilleAdversaire | null; // la feuille vivante
  source: string; // identité pour la bibliothèque (ne pas se redessiner soi-même)
  edition: HTMLElement | null; // calque d'édition (déplacer, redimensionner)
  fin: HTMLElement | null; // bouton « terminer »
  grip: HTMLElement | null; // poignée de redimensionnement
}

const INTERACTIF = 'input, textarea, button, select'; // ce qui reçoit le doigt sans déplacer la table

export function initAdversaires(f: FournituresAdversaires): AdversairesTable {
  const { table, monde, etat } = f; // raccourcis
  const dessins = new Map<string, Dessin>(); // id → dessin
  let choisi: string | null = null; // fiche en édition (null = toutes verrouillées)

  const trouver = (id: string | null): ObjetAdversaire | undefined => (id === null ? undefined : etat.adversaires.find((o) => o.id === id)); // l'objet
  const remplacer = (n: ObjetAdversaire): void => { etat.adversaires = etat.adversaires.map((o) => (o.id === n.id ? n : o)); }; // met à jour un objet
  const zoom = (): number => etat.vue.zoom; // zoom courant

  // Place le conteneur et réduit la feuille à sa taille.
  const placer = (o: ObjetAdversaire, d: Dessin): void => {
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

  // (Re)construit la feuille d'un adversaire posé depuis la bibliothèque (la photocopie).
  const construire = (o: ObjetAdversaire, d: Dessin): void => {
    d.feuille?.fermer(); d.feuille?.feuille.remove(); // ancienne feuille retirée
    const fiche = adversaireDe(o.copieId); // la photocopie
    if (!fiche) { d.feuille = null; return; } // disparue : sera retirée
    const m = creerFeuilleAdversaire({ fiche, enregistrer: (x) => { enregistrerAdversaire(x, d.source); }, verrou: true }); // même donnée que la fiche en grand
    const cadre = document.createElement('div'); cadre.className = 'fa-pose'; cadre.append(m.feuille); // papier de 1100 × 851 qui contient la feuille agrandie
    d.feuille = { feuille: cadre, fermer: m.fermer }; d.el.prepend(cadre); // sous le calque d'édition
    placer(o, d); // réduit à la taille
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
    l.push({ libelle: 'Éditer', signe: '✎', action: () => { const fi = adversaireDe(o.copieId); if (fi) void ouvrirAdversaire({ fiche: fi, enregistrer: (x) => { enregistrerAdversaire(x, 'dialogue'); } }); } }); // la boîte plein écran
    l.push({ libelle: 'Devant', signe: '▲', action: () => { etat.adversaires = ordreFiche(etat.adversaires, id, f.zExtremes().max + 1); modifie(); } });
    l.push({ libelle: 'Derrière', signe: '▼', action: () => { etat.adversaires = ordreFiche(etat.adversaires, id, f.zExtremes().min - 1); modifie(); } });
    l.push({ libelle: 'Retirer', signe: '🗑', danger: true, action: () => { etat.adversaires = retirerFiche(etat.adversaires, id); if (choisi === id) choisi = null; nettoyerCopies(); modifie(); } }); // la photocopie disparaît avec sa carte (la fiche du menu reste)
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
    let depart: { o: ObjetAdversaire; p: { x: number; y: number }; d: number } | null = null; // état au début du geste
    const commencer = (): void => {
      const o = trouver(id); const [a, b] = [...doigts.values()]; // l'objet, les doigts
      depart = o && a ? { o, p: a, d: b ? Math.hypot(b.x - a.x, b.y - a.y) : 0 } : null; // point de départ
    };
    const maj = (n: ObjetAdversaire): void => { remplacer({ ...n, z: trouver(id)?.z ?? n.z }); const o = trouver(id); if (o) placer(o, d); f.sauver(); }; // applique et sauve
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
    let g: { o: ObjetAdversaire; x: number; y: number } | null = null;
    grip.addEventListener('pointerdown', (e) => { const o = trouver(id); if (!o || e.button !== 0) return; e.stopPropagation(); grip.setPointerCapture(e.pointerId); g = { o, x: e.clientX, y: e.clientY }; });
    grip.addEventListener('pointermove', (e) => { if (g) maj(redimensionnerFiche(g.o, (e.clientX - g.x) / zoom(), (e.clientY - g.y) / zoom())); });
    const finGrip = (): void => { g = null; }; grip.addEventListener('pointerup', finGrip); grip.addEventListener('pointercancel', finGrip);
  };

  // Crée le dessin d'une fiche posée.
  const creer = (o: ObjetAdversaire): Dessin => {
    const el = document.createElement('div'); // conteneur
    el.className = 'objet-fiche objet-adversaire'; el.dataset.objetId = o.id; el.dataset.objetType = 'adversaire'; // pour le double-clic de la table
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
    const ids = new Set(etat.adversaires.map((o) => o.id)); // fiches existantes
    for (const [id, d] of dessins) if (!ids.has(id)) { d.feuille?.fermer(); d.el.remove(); dessins.delete(id); } // dessins sans objet
    for (const o of etat.adversaires) {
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

  // Supprime les photocopies qui ne sont plus sur la table.
  const nettoyerCopies = (): void => {
    const avant = bibliothequePnj(); const apres = garderCopiesPosees(avant, new Set(etat.adversaires.map((o) => o.copieId)));
    if (apres !== avant) remplacerBibliothequePnj(apres, `table:copies`);
  };

  // Photocopie une fiche du menu et pose la copie sur la table, au point donné (canevas).
  const poser = (sourceId: string, centre: { x: number; y: number }, largeurVue: number): ObjetAdversaire | null => {
    const r = photocopierAdv(bibliothequePnj(), sourceId, crypto.randomUUID(), Date.now()); // « Nom #n »
    if (!r.copie) { showToast('Impossible de poser ce PNJ (introuvable ou bibliothèque pleine).', 'error'); return null; }
    const id = crypto.randomUUID(); const avant = etat.adversaires.length;
    etat.adversaires = poserAdversaire(etat.adversaires, id, r.copie.id, centre, largeurVue, f.zExtremes().max);
    if (etat.adversaires.length === avant) { showToast('Trop d’objets sur la table.', 'error'); return null; } // plafond : la copie n'est pas gardée
    if (!remplacerBibliothequePnj(r.bib, 'table:copie')) showToast("Impossible d'enregistrer la copie (stockage plein ?).", 'error');
    modifie(); showToast(`${r.copie.nom} posé sur la table.`, 'ok');
    return trouver(id) ?? null;
  };

  // Cadre un adversaire posé.
  const voir = (copieId: string): boolean => {
    const o = etat.adversaires.find((x) => x.copieId === copieId); if (!o) return false;
    f.cadrer({ x: o.x, y: o.y, w: o.w, h: hauteurFiche(o) }); return true;
  };

  // Fiche du menu lâchée sur la table : photocopiée et posée au point de dépôt.
  brancherDepot((c: Glissee, clientX: number, clientY: number) => {
    if (!('adversaire' in c)) return; // autre chose : un autre module
    const r = table.getBoundingClientRect(); const v = etat.vue;
    poser(c.adversaire.advId, versCanevas(v, clientX - r.left, clientY - r.top), r.width / v.zoom);
  });

  // Une copie a changé ailleurs (fiche en grand, menu) : on redessine les cartes posées (sauf celle qui vient d'écrire) ; une copie supprimée disparaît.
  surChangementPnj((source) => {
    const restantes = garderAdversairesExistants(etat.adversaires, new Set(bibliothequePnj().fiches.map((x) => x.id)));
    if (restantes.length !== etat.adversaires.length) { etat.adversaires = restantes; modifie(); }
    for (const [id, d] of dessins) { const o = trouver(id); if (o && source !== d.source && source !== 'table:copie' && source !== 'table:copies') construire(o, d); }
  });

  // Clavier : Échap quitte l'édition.
  document.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape' && choisi) choisir(null);
  });

  // Au démarrage : on retire les cartes dont la copie a disparu, et les copies qui ne sont plus posées.
  etat.adversaires = garderAdversairesExistants(etat.adversaires, new Set(bibliothequePnj().fiches.map((x) => x.id)));
  nettoyerCopies();
  synchroniser();
  return { voir, redessiner: () => { for (const o of etat.adversaires) { const d = dessins.get(o.id); if (d) placer(o, d); } }, deselectionner: () => choisir(null) };
}
