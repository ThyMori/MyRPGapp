// Sélection multiple sur la table (DOM) : rectangle de sélection, Maj / Ctrl-clic, toucher, déplacement et agrandissement du groupe, barre d'alignement.
// La logique (rectangles, alignement, rangement) est dans src/table/ (pure, testée) ; ici on ne fait que brancher les gestes et dessiner.
import type { EtatTable } from '../table/etat'; // état de la table
import { ecrireBoites, lireBoites, type Boite } from '../table/boitesTable'; // objets ↔ boîtes
import { caler, colonnesDefaut, englobante, espaceDefaut, grille, repartir, uniformiser, type Cote, type Dimension, type Reference } from '../table/alignement'; // alignement et rangement
import { ajouter, basculer, choisies, dansRect, deplacerGroupe, echellerGroupe, garderExistants, rectEntre } from '../table/selection'; // sélection
import { versCanevas, type Pt } from '../table/vue'; // géométrie de la vue
import { borneBarre, nettoyerPosBarre, type PosBarre } from '../table/positionBarre'; // position de la barre
import { loadJson, saveJson } from '../state/storage'; // stockage local
import { radialOuvert } from '../ui/menuRadial'; // menu radial ouvert ?
import { showToast } from '../ui/toast'; // messages

// Ce que la table fournit.
export interface FournituresSelection {
  table: HTMLElement; // zone de la table
  monde: HTMLElement; // repère du canevas (zoomé)
  hote: HTMLElement; // conteneur de la table (la barre d'alignement s'y pose)
  bouton: HTMLElement; // bouton « Sélection multiple »
  etat: EtatTable; // état (les objets y sont)
  appliquer: () => void; // redessine tout et sauvegarde après un changement d'objets
  position: (e: PointerEvent) => Pt; // position du pointeur dans la table
  reprendre: (id: number, p: Pt) => void; // confie un doigt à la table (déplacement, pincement)
}

// Ce que rend le module.
export interface SelectionTable {
  redessiner: () => void; // la vue a changé (ou des objets) : replace les contours
}

const SEUIL_PX = 6; // en dessous, un glisser est un simple toucher
const Z = 10_000_000; // devant tous les objets (leurs z restent bien plus petits)

export function initSelection(f: FournituresSelection): SelectionTable {
  const { table, monde, etat } = f; // raccourcis
  let sel: string[] = []; // identifiants choisis
  let mode = false; // le bouton est enfoncé : toucher un objet le choisit, glisser dans le vide trace un rectangle
  let reference: Reference = 'plusGrande'; // sur quoi s'alignent les tailles
  let colonnes: number | null = null; // colonnes de la grille (null = automatique)
  const contours = new Map<string, HTMLElement>(); // id → cadre autour d'un objet choisi

  const actif = (): boolean => mode || sel.length > 0; // la sélection est-elle en jeu ?
  const toutes = (): Boite[] => lireBoites(etat); // toutes les boîtes de la table
  const choix = (): Boite[] => choisies(toutes(), sel); // celles qui sont choisies
  const zoom = (): number => etat.vue.zoom; // zoom courant
  const appliquer = (bs: Boite[]): void => { Object.assign(etat, ecrireBoites(etat, bs)); f.appliquer(); }; // reporte dans l'état, redessine, sauve

  // --- Éléments dessinés ---
  const rectEl = document.createElement('div'); rectEl.className = 'sel-rect'; rectEl.hidden = true; table.append(rectEl); // rectangle tracé (en pixels de la table)
  const groupe = document.createElement('div'); groupe.className = 'sel-groupe'; groupe.hidden = true; // cadre du groupe : on le saisit pour tout déplacer
  const poignee = document.createElement('div'); poignee.className = 'sel-poignee'; poignee.textContent = '◢'; poignee.setAttribute('aria-label', 'Agrandir ou réduire le groupe'); groupe.append(poignee); // coin bas droit
  monde.append(groupe); // dans le repère zoomé
  const barre = document.createElement('div'); barre.className = 'sel-barre'; barre.hidden = true; barre.setAttribute('role', 'toolbar'); barre.setAttribute('aria-label', 'Alignement des objets choisis'); f.hote.append(barre); // la barre d'outils

  // --- Barre d'alignement (déplaçable par sa poignée : on peut la pousser pour voir ce qu'elle cachait) ---
  const CLE_POS = 'table-selection-barre'; // clé de stockage de sa position
  let posBarre: PosBarre | null = nettoyerPosBarre(loadJson(CLE_POS)); // dernière place choisie (null = place d'origine)
  const poser = (): void => { // applique la position, bornée à la zone visible
    if (!posBarre || barre.hidden) return;
    const h = f.hote.getBoundingClientRect(); const p = borneBarre(posBarre, { w: barre.offsetWidth, h: barre.offsetHeight }, { w: h.width, h: h.height });
    barre.style.left = `${p.x}px`; barre.style.top = `${p.y}px`; barre.style.right = 'auto'; barre.style.marginInline = '0'; // place libre
  };
  const prise = document.createElement('div'); prise.className = 'sel-prise'; prise.textContent = '⠿ Alignement · glisse pour déplacer'; prise.title = 'Glisse pour déplacer cette fenêtre'; barre.append(prise); // poignée en haut
  let tire: { id: number; x0: number; y0: number; depart: PosBarre } | null = null; // glissement en cours
  prise.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return; e.preventDefault(); prise.setPointerCapture(e.pointerId);
    const b = barre.getBoundingClientRect(), h = f.hote.getBoundingClientRect(); tire = { id: e.pointerId, x0: e.clientX, y0: e.clientY, depart: { x: b.left - h.left, y: b.top - h.top } }; // place actuelle
  });
  prise.addEventListener('pointermove', (e) => {
    if (!tire || e.pointerId !== tire.id) return;
    posBarre = { x: tire.depart.x + e.clientX - tire.x0, y: tire.depart.y + e.clientY - tire.y0 }; poser(); // suit le doigt
  });
  const lacher = (e: PointerEvent): void => { if (!tire || e.pointerId !== tire.id) return; tire = null; if (posBarre) { const b = barre.getBoundingClientRect(), h = f.hote.getBoundingClientRect(); posBarre = { x: b.left - h.left, y: b.top - h.top }; void saveJson(CLE_POS, posBarre); } }; // mémorise la place bornée
  prise.addEventListener('pointerup', lacher); prise.addEventListener('pointercancel', lacher);
  window.addEventListener('resize', poser); // l'écran change de taille : la barre reste visible
  const mini = new Map<HTMLButtonElement, number>(); // bouton → nombre d'objets nécessaires
  const compte = document.createElement('span'); compte.className = 'sel-compte';
  const bouton = (texte: string, titre: string, min: number, action: () => void): HTMLButtonElement => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'sel-btn'; b.textContent = texte; b.title = titre; b.setAttribute('aria-label', titre); // texte seul, jamais de HTML
    b.addEventListener('click', () => { if (sel.length >= min) action(); }); mini.set(b, min); return b;
  };
  const ligne = (titre: string, ...els: HTMLElement[]): HTMLElement => {
    const l = document.createElement('div'); l.className = 'sel-ligne'; const t = document.createElement('span'); t.className = 'sel-titre'; t.textContent = titre; l.append(t, ...els); barre.append(l); return l;
  };
  const caleCote = (c: Cote) => (): void => appliquer(caler(choix(), c)); // action de calage
  const taille = (d: Dimension) => (): void => appliquer(uniformiser(choix(), d, reference)); // action de taille

  const quitter = bouton('✕', 'Quitter la sélection (Échap)', 0, () => { vider(true); }); quitter.classList.add('sel-quitter');
  const tout = bouton('Tout', 'Choisir tous les objets (Ctrl+A)', 0, () => { sel = toutes().map((b) => b.id); majTout(); });
  const aucun = bouton('Aucun', 'Ne plus rien choisir', 0, () => { sel = []; majTout(); });
  ligne('', compte, tout, aucun, quitter);
  ligne('Caler', bouton('Gauche', 'Caler sur le plus à gauche', 2, caleCote('gauche')), bouton('Droite', 'Caler sur le plus à droite', 2, caleCote('droite')),
    bouton('Haut', 'Caler sur le plus haut', 2, caleCote('haut')), bouton('Bas', 'Caler sur le plus bas', 2, caleCote('bas')),
    bouton('Milieu ↔', 'Centrer horizontalement (même axe vertical)', 2, caleCote('centreH')), bouton('Milieu ↕', 'Centrer verticalement (même axe horizontal)', 2, caleCote('centreV')));
  ligne('Répartir', bouton('↔ Horizontal', 'Répartir à égale distance, horizontalement (3 objets au moins)', 3, () => appliquer(repartir(choix(), 'h'))),
    bouton('↕ Vertical', 'Répartir à égale distance, verticalement (3 objets au moins)', 3, () => appliquer(repartir(choix(), 'v'))));
  const refs: [Reference, string][] = [['plusGrande', 'La plus grande'], ['plusPetite', 'La plus petite'], ['moyenne', 'La moyenne']]; // références
  const boutonsRef = refs.map(([r, t]) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'sel-btn sel-ref'; b.textContent = t; b.addEventListener('click', () => { reference = r; majBarre(); }); return b; });
  ligne('Même…', ...boutonsRef);
  ligne('', bouton('Largeur', 'Même largeur (le rapport de chaque objet est gardé)', 2, taille('largeur')), bouton('Hauteur', 'Même hauteur', 2, taille('hauteur')), bouton('Taille', 'Même taille (même surface)', 2, taille('taille')));
  const nbCols = document.createElement('span'); nbCols.className = 'sel-cols';
  const moins = bouton('−', 'Une colonne de moins', 2, () => { colonnes = Math.max(1, (colonnes ?? colonnesDefaut(sel.length)) - 1); majBarre(); });
  const plus = bouton('+', 'Une colonne de plus', 2, () => { colonnes = Math.min(sel.length, (colonnes ?? colonnesDefaut(sel.length)) + 1); majBarre(); });
  ligne('Grille', moins, nbCols, plus, bouton('Ranger', 'Ranger en grille (de haut en bas, de gauche à droite)', 2, () => { const bs = choix(); appliquer(grille(bs, colonnes ?? colonnesDefaut(bs.length), espaceDefaut(bs))); }));

  // Met à jour le texte, l'état des boutons et la barre entière.
  const majBarre = (): void => {
    const n = sel.length; // objets choisis
    barre.hidden = !actif(); // visible tant que la sélection est en jeu
    compte.textContent = n === 0 ? 'Rien de choisi' : n === 1 ? '1 objet' : `${n} objets`; // résumé
    for (const [b, min] of mini) b.disabled = n < min; // pas assez d'objets : bouton grisé
    boutonsRef.forEach((b, i) => b.setAttribute('aria-pressed', String(refs[i][0] === reference))); // référence choisie
    nbCols.textContent = `${Math.min(colonnes ?? colonnesDefaut(n), Math.max(1, n))} col.`; // colonnes de la grille
    f.bouton.setAttribute('aria-pressed', String(actif())); // le bouton de la table est enfoncé
    poser(); // à sa place choisie
  };

  // Replace les contours, le cadre du groupe et la barre (appelé à chaque changement de vue ou d'objets).
  const redessiner = (): void => {
    const bs = toutes(); // boîtes actuelles
    sel = garderExistants(sel, bs); // un objet retiré n'est plus choisi
    const z = zoom(); // zoom (les traits gardent la même épaisseur à l'écran)
    const choisis = choisies(bs, sel); // boîtes choisies
    for (const [id, el] of contours) if (!sel.includes(id)) { el.remove(); contours.delete(id); } // plus choisis
    for (const b of choisis) {
      let el = contours.get(b.id); // cadre existant
      if (!el) { el = document.createElement('div'); el.className = 'sel-objet'; monde.append(el); contours.set(b.id, el); } // nouveau cadre
      el.style.cssText = `left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px;border-width:${2 / z}px;z-index:${Z}`; // sur l'objet
    }
    const g = englobante(choisis); // cadre du groupe
    groupe.hidden = !g;
    if (g) {
      groupe.style.cssText = `left:${g.x}px;top:${g.y}px;width:${g.w}px;height:${g.h}px;border-width:${2 / z}px;z-index:${Z + 1}`; // autour de tout
      poignee.style.cssText = `width:${44 / z}px;height:${44 / z}px;font-size:${24 / z}px;right:${-4 / z}px;bottom:${-4 / z}px`; // 44 px à l'écran
    }
    majBarre(); // textes et boutons
  };
  const majTout = (): void => { colonnes = null; redessiner(); }; // la sélection a changé
  const vider = (quitterMode: boolean): void => { sel = []; if (quitterMode) mode = false; majTout(); }; // plus rien de choisi

  // Le bouton de la table : active ou quitte la sélection.
  f.bouton.addEventListener('click', () => {
    mode = !actif(); // actif → on quitte ; sinon on entre
    if (!mode) sel = [];
    else showToast('Touche les objets pour les choisir, ou glisse dans le vide pour tracer un rectangle. À la souris : Maj ou Ctrl + clic.', 'info');
    majTout();
  });

  // L'objet sous un point de l'écran (le plus en avant) ou null.
  const idSous = (cx: number, cy: number): string | null => {
    const ids = new Set(toutes().map((b) => b.id)); // objets sélectionnables
    for (const el of document.elementsFromPoint(cx, cy)) { // du plus en avant au plus en arrière
      const h = el.closest<HTMLElement>('[data-objet-id], [data-feuille-id]'); const id = h?.dataset.objetId ?? h?.dataset.feuilleId; // identifiant porté par l'élément
      if (id && ids.has(id)) return id;
    }
    return null;
  };

  // --- Rectangle de sélection ---
  let trace: { id: number; p0: Pt; additif: boolean; deplace: boolean } | null = null; // geste en cours
  const IGNORER = 'button, input, textarea, select, dialog, .sel-barre, .sel-groupe, .tb-radial'; // ce qui garde ses propres gestes
  const annuler = (): void => {
    if (trace) { try { table.releasePointerCapture(trace.id); } catch { /* déjà relâché */ } }
    trace = null; rectEl.hidden = true;
  };
  table.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || radialOuvert()) return;
    if (trace && e.pointerId !== trace.id) { // un 2e doigt : on rend les deux à la table pour pincer
      const t = trace; annuler(); f.reprendre(t.id, t.p0); f.reprendre(e.pointerId, f.position(e)); e.stopImmediatePropagation(); return;
    }
    const modif = e.shiftKey || e.ctrlKey || e.metaKey; // touche de sélection (souris)
    if (!(actif() || (modif && e.pointerType === 'mouse'))) return; // la sélection n'est pas en jeu : la table agit comme d'habitude
    if (e.target instanceof Element && e.target.closest(IGNORER)) return; // un bouton, la barre, le cadre du groupe
    e.stopImmediatePropagation(); // ni la table ni l'objet ne bougent
    table.setPointerCapture(e.pointerId);
    trace = { id: e.pointerId, p0: f.position(e), additif: modif, deplace: false };
  }, true);
  table.addEventListener('pointermove', (e) => {
    if (!trace || e.pointerId !== trace.id) return;
    const p = f.position(e); // position actuelle
    if (!trace.deplace && Math.hypot(p.x - trace.p0.x, p.y - trace.p0.y) > SEUIL_PX) trace.deplace = true; // un vrai glisser
    if (!trace.deplace) return;
    const r = rectEntre(trace.p0, p); rectEl.hidden = false; rectEl.style.cssText = `left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px`; // rectangle à l'écran
  });
  table.addEventListener('pointerup', (e) => {
    if (!trace || e.pointerId !== trace.id) return;
    const t = trace; annuler(); e.stopImmediatePropagation(); // fin du geste
    const p = f.position(e); // où on a lâché
    if (t.deplace) { // rectangle : on prend ce qui est entièrement dedans
      const r = rectEntre(versCanevas(etat.vue, t.p0.x, t.p0.y), versCanevas(etat.vue, p.x, p.y)); const ids = dansRect(toutes(), r);
      sel = t.additif ? ajouter(sel, ids) : ids;
      if (ids.length === 0 && !t.additif) showToast('Aucun objet entièrement dans le rectangle.', 'info');
    } else { // toucher : choisit ou défait un objet ; dans le vide, vide la sélection
      const id = idSous(e.clientX, e.clientY);
      if (id) sel = basculer(sel, id); else if (!t.additif) sel = [];
    }
    majTout();
  }, true);
  table.addEventListener('pointercancel', (e) => { if (trace && e.pointerId === trace.id) annuler(); });

  // --- Cadre du groupe : glisser = tout déplacer, coin = tout agrandir ---
  let geste: { id: number; x0: number; y0: number; depart: Boite[]; deplace: boolean; echelle: boolean; w: number; h: number } | null = null; // geste en cours
  groupe.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.stopPropagation(); // la table ne bouge pas
    if (geste && e.pointerId !== geste.id) { // un 2e doigt : pincement de la table
      const g = geste; geste = null; f.reprendre(g.id, { x: g.x0 - table.getBoundingClientRect().left, y: g.y0 - table.getBoundingClientRect().top }); f.reprendre(e.pointerId, f.position(e)); return;
    }
    const depart = choix(); const g = englobante(depart); if (!g) return;
    groupe.setPointerCapture(e.pointerId);
    geste = { id: e.pointerId, x0: e.clientX, y0: e.clientY, depart, deplace: false, echelle: e.target === poignee, w: g.w, h: g.h };
  });
  groupe.addEventListener('pointermove', (e) => {
    if (!geste || e.pointerId !== geste.id) return;
    const z = zoom(); const dx = (e.clientX - geste.x0) / z, dy = (e.clientY - geste.y0) / z; // déplacement en unités du canevas
    if (!geste.deplace && Math.hypot(dx * z, dy * z) > SEUIL_PX) geste.deplace = true;
    if (!geste.deplace) return;
    if (geste.echelle) { // coin : facteur d'après la diagonale
      const w = geste.w, h = Math.max(1, geste.h); const facteur = Math.min(20, Math.max(0.05, (w + (dx + (dy * w) / h) / 2) / Math.max(1, w)));
      appliquer(echellerGroupe(geste.depart, facteur));
    } else appliquer(deplacerGroupe(geste.depart, dx, dy)); // tout suit le doigt
  });
  const finGeste = (e: PointerEvent, annule: boolean): void => {
    if (!geste || e.pointerId !== geste.id) return;
    const g = geste; geste = null;
    if (!g.deplace && !g.echelle && !annule) { const id = idSous(e.clientX, e.clientY); if (id) { sel = basculer(sel, id); majTout(); } } // un toucher sur le cadre choisit ou défait l'objet dessous
  };
  groupe.addEventListener('pointerup', (e) => finGeste(e, false)); groupe.addEventListener('pointercancel', (e) => finGeste(e, true));

  // --- Clavier ---
  document.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement | null; // où on tape
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return; // on écrit : ne rien faire
    if (document.querySelector('dialog[open]') || !actif()) return; // une boîte est ouverte, ou la sélection n'est pas en jeu
    if (e.key === 'Escape') vider(true); // quitte
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); sel = toutes().map((b) => b.id); majTout(); } // tout choisir
  });

  redessiner(); // premier dessin (barre cachée)
  return { redessiner };
}
