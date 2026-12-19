// Les feuilles de brouillon posées sur la table : une page où l'on écrit (double-clic = case de texte en écriture manuscrite) et dessine (stylet = tracé vectoriel).
// Doigt (tactile) : déplace et zoome la table, comme partout. Stylet : dessine. Souris : dessine quand la feuille est choisie (un clic la choisit), sinon déplace la table.
// Les données (src/table/feuilles.ts) sont séparées du dessin : un tracé est une suite de points, dessinée en SVG (vectoriel, net à tous les zooms).
import { CARREAU, EPAISSEURS, contourDechire, echelleDepart, echeller, FEUILLE_H, FEUILLE_L, NB_ENCRES, RAYON_GOMME, TAILLES_TEXTE, TEXTES_MAX, TEXTE_MAX, TRAITS_MAX, ajouterPoint, cheminTrait, dimensions, gommer, longueur, majFeuille, ordreFeuille, pageDepuisCanevas, poserFeuille, rectFeuille, tourner, transformation, vider, type ObjetFeuille, type TexteFeuille, type Trait } from '../table/feuilles'; // données et géométrie
import { deplacerFiche, retirerFiche } from '../table/fiches'; // déplacement et retrait communs aux objets
import type { EtatTable } from '../table/etat'; // état de la table
import type { Rect } from '../table/vueSur'; // rectangle du canevas
import { versCanevas } from '../table/vue'; // point de l'écran → canevas
import { ouvrirRadial, radialOuvert, type EntreeRadial } from '../ui/menuRadial'; // menu radial
import { armerAppuiLong } from '../ui/appuiLong'; // appui long
import { showToast } from '../ui/toast'; // messages

// Ce que la table fournit.
export interface FournituresFeuilles {
  table: HTMLElement; // zone de la table
  monde: HTMLElement; // repère du canevas
  etat: EtatTable; // état (les feuilles y sont)
  sauver: () => void; // sauvegarde différée
  zExtremes: () => { min: number; max: number }; // plus petit et plus grand z de tous les objets
  centreVisible: () => { x: number; y: number; largeur: number }; // centre de ce qu'on voit (canevas)
  hauteurVisible: () => number; // hauteur de ce qu'on voit (canevas)
  cadrer: (r: Rect) => void; // zoome la vue sur un rectangle
}

// Ce que rend le module.
export interface FeuillesTable {
  creer: (centre?: { x: number; y: number }) => void; // pose une feuille vierge (au point donné du canevas, sinon au centre de la vue)
  brancherOutil: (bouton: HTMLElement) => void; // l'outil de la table : toucher = poser au centre, glisser = choisir la place
  redessiner: () => void; // la vue a changé
  deselectionner: () => void; // clic dans le vide
}

type Outil = 'stylo' | 'gomme' | 'deplacer'; // outils de la barre
interface Instantane { traits: Trait[]; textes: TexteFeuille[] } // un état à retrouver avec « Annuler »

// Un objet dessiné.
interface Dessin {
  el: HTMLElement; // cadre (position et taille de la feuille vue)
  page: HTMLElement; // la page, tournée par CSS
  svg: SVGSVGElement; // les tracés
  refTraits: Trait[] | null; // tracés actuellement dessinés (pour savoir s'il faut refaire)
  refTextes: TexteFeuille[] | null; // textes actuellement dessinés
  poignee: HTMLElement; // poignée pour déplacer la feuille
}

const SVG = 'http://www.w3.org/2000/svg'; // espace de noms SVG
const DELAI_TAP = 350; // durée maximale d'un toucher bref (ms)
const HISTORIQUE_MAX = 40; // pas d'annulation gardés par feuille

export function initFeuilles(f: FournituresFeuilles): FeuillesTable {
  const { table, monde, etat } = f; // raccourcis
  const dessins = new Map<string, Dessin>(); // id → dessin
  const historique = new Map<string, Instantane[]>(); // id → états précédents (en mémoire seulement)
  let choisi: string | null = null; // feuille choisie (null = aucune)
  let outil: Outil = 'stylo'; // outil courant
  let encre = 0; // couleur d'encre courante
  let epaisseur = 0; // indice de l'épaisseur courante (trait et taille du texte)
  let dernierTap: { t: number; x: number; y: number; id: string } | null = null; // dernier toucher bref (double-clic)

  const trouver = (id: string | null): ObjetFeuille | undefined => (id === null ? undefined : etat.feuilles.find((o) => o.id === id)); // l'objet
  const remplacer = (n: ObjetFeuille): void => { etat.feuilles = majFeuille(etat.feuilles, n); }; // met à jour un objet
  const zoom = (): number => etat.vue.zoom; // zoom courant
  const canevas = (cx: number, cy: number): { x: number; y: number } => { const r = table.getBoundingClientRect(); return versCanevas(etat.vue, cx - r.left, cy - r.top); }; // écran → canevas
  const page = (o: ObjetFeuille, cx: number, cy: number): { x: number; y: number } => { const c = canevas(cx, cy); return pageDepuisCanevas(o, c.x, c.y); }; // (tient compte de l'échelle) // écran → page

  // ---- Barre d'outils (en haut de la table, visible quand une feuille est choisie) ----
  const barre = document.createElement('div'); barre.className = 'barre-feuille'; barre.hidden = true; barre.setAttribute('role', 'toolbar'); barre.setAttribute('aria-label', 'Feuille de brouillon');
  table.append(barre);
  const bouton = (texte: string, titre: string, clic: () => void, classe = ''): HTMLButtonElement => {
    const b = document.createElement('button'); b.type = 'button'; b.className = `bf-btn ${classe}`.trim(); b.textContent = texte; b.title = titre; b.setAttribute('aria-label', titre);
    b.addEventListener('pointerdown', (e) => e.stopPropagation()); b.addEventListener('click', clic); barre.append(b); return b;
  };
  const sep = (): void => { const s = document.createElement('span'); s.className = 'bf-sep'; barre.append(s); };
  const boutonsOutil = new Map<Outil, HTMLButtonElement>();
  boutonsOutil.set('stylo', bouton('✎', 'Stylo : le stylet dessine (la souris aussi quand la feuille est choisie)', () => { outil = 'stylo'; majBarre(); }));
  boutonsOutil.set('gomme', bouton('⌫', 'Gomme : efface les tracés touchés', () => { outil = 'gomme'; majBarre(); }));
  boutonsOutil.set('deplacer', bouton('✥', 'Déplacer la feuille (doigt ou souris)', () => { outil = 'deplacer'; majBarre(); }));
  sep();
  const boutonsEncre: HTMLButtonElement[] = [];
  for (let i = 0; i < NB_ENCRES; i++) { const b = bouton('', `Encre ${i + 1}`, () => { encre = i; majBarre(); }, 'bf-encre'); b.style.setProperty('--c', `var(--encre-${i})`); boutonsEncre.push(b); }
  sep();
  const boutonsEpaisseur = EPAISSEURS.map((_, i) => bouton(i === 0 ? '·' : '●', i === 0 ? 'Fin (texte plus petit)' : 'Épais (texte plus grand)', () => { epaisseur = i; majBarre(); }));
  sep();
  bouton('↶', 'Annuler', () => annuler());
  bouton('−', 'Réduire la feuille', () => { const o = trouver(choisi); if (o) { remplacer(echeller(o, 0.8)); modifie(); } });
  bouton('+', 'Agrandir la feuille', () => { const o = trouver(choisi); if (o) { remplacer(echeller(o, 1.25)); modifie(); } });
  bouton('⟲', 'Tourner à gauche', () => tournerChoisie(-1));
  bouton('⟳', 'Tourner à droite (portrait ↔ paysage)', () => tournerChoisie(1));
  bouton('✓', 'Terminer', () => choisir(null), 'bf-fin');
  const majBarre = (): void => {
    barre.hidden = choisi === null; // visible seulement avec une feuille choisie
    for (const [o, b] of boutonsOutil) b.setAttribute('aria-pressed', String(o === outil));
    boutonsEncre.forEach((b, i) => b.setAttribute('aria-pressed', String(i === encre)));
    boutonsEpaisseur.forEach((b, i) => b.setAttribute('aria-pressed', String(i === epaisseur)));
    for (const d of dessins.values()) d.el.dataset.outil = d.el.classList.contains('choisie') ? outil : ''; // curseur
  };

  // ---- Historique ----
  const retenir = (o: ObjetFeuille): void => { const h = historique.get(o.id) ?? []; h.push({ traits: o.traits, textes: o.textes }); if (h.length > HISTORIQUE_MAX) h.shift(); historique.set(o.id, h); }; // garde l'état d'avant
  const annuler = (): void => {
    const o = trouver(choisi); const h = o ? historique.get(o.id) : undefined; const e = h?.pop(); // dernier état gardé
    if (!o || !e) { showToast('Rien à annuler.', 'ok'); return; }
    remplacer({ ...o, traits: e.traits, textes: e.textes }); modifie(); // retrouvé
  };

  // ---- Dessin d'une feuille ----
  const placer = (o: ObjetFeuille, d: Dessin): void => {
    const dim = dimensions(o.rot, o.echelle); const z = zoom(); // taille de la feuille vue
    d.el.style.cssText = `left:${o.x}px;top:${o.y}px;width:${dim.w}px;height:${dim.h}px;z-index:${o.z}`; // place (le repère du monde est déjà zoomé)
    d.page.style.transform = transformation(o.rot, o.echelle); // portrait ou paysage, à sa taille
    d.poignee.style.cssText = `width:${40 / z}px;height:${40 / z}px;font-size:${22 / z}px;border-width:${1.5 / z}px;top:${-46 / z}px`; // la poignée garde la même taille à l'écran
    d.el.classList.toggle('choisie', o.id === choisi); // marque
    d.el.style.outline = o.id === choisi ? `${2 / z}px solid var(--accent)` : ''; // cadre de sélection
    d.el.style.outlineOffset = `${2 / z}px`;
  };
  const chemin = (t: Trait): SVGPathElement => {
    const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', cheminTrait(t.pts)); p.setAttribute('stroke-width', String(t.largeur)); p.style.setProperty('--c', `var(--encre-${t.encre})`); p.dataset.id = t.id; return p; // tracé
  };
  const refaireTraits = (o: ObjetFeuille, d: Dessin): void => { d.svg.replaceChildren(...o.traits.map(chemin)); d.refTraits = o.traits; }; // tous les tracés
  const champTexte = (o: ObjetFeuille, t: TexteFeuille): HTMLTextAreaElement => {
    const a = document.createElement('textarea'); a.className = 'bf-texte'; a.value = t.texte; a.rows = 1; a.spellcheck = false; a.maxLength = TEXTE_MAX; a.dataset.id = t.id;
    a.style.cssText = `left:${t.x}px;top:${t.y}px;width:${Math.max(120, FEUILLE_L - t.x - 12)}px;font-size:${t.taille}px;line-height:${t.taille > 30 ? 2 * CARREAU : CARREAU}px;--c:var(--encre-${t.encre})`; // les lignes du texte suivent les lignes de la feuille
    const ajuster = (): void => { a.style.height = 'auto'; a.style.height = `${a.scrollHeight}px`; }; // la case grandit avec le texte
    a.addEventListener('input', () => { // le texte change : mémorisé tout de suite
      ajuster(); const cur = trouver(o.id); if (!cur) return;
      const n = { ...cur, textes: cur.textes.map((x) => (x.id === t.id ? { ...x, texte: a.value } : x)) }; remplacer(n);
      const d = dessins.get(o.id); if (d) d.refTextes = n.textes; // pas besoin de refaire les champs (on perdrait le curseur)
      f.sauver();
    });
    a.addEventListener('blur', () => { // case laissée vide : retirée
      const cur = trouver(o.id); if (!cur || a.value.trim() !== '') return;
      remplacer({ ...cur, textes: cur.textes.filter((x) => x.id !== t.id) }); modifie();
    });
    a.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') a.blur(); }); // les raccourcis de l'app ne s'appliquent pas pendant la saisie
    queueMicrotask(ajuster); // taille initiale (après insertion dans la page)
    return a;
  };
  const refaireTextes = (o: ObjetFeuille, d: Dessin): void => {
    for (const a of d.page.querySelectorAll('.bf-texte')) a.remove(); // anciens champs
    for (const t of o.textes) d.page.append(champTexte(o, t));
    d.refTextes = o.textes;
    void document.fonts?.ready.then(() => { for (const a of d.page.querySelectorAll<HTMLTextAreaElement>('.bf-texte')) { a.style.height = 'auto'; a.style.height = `${a.scrollHeight}px`; } }); // police manuscrite chargée
  };

  // ---- Choix, rotation, modifications ----
  const synchroniser = (): void => {
    const ids = new Set(etat.feuilles.map((o) => o.id));
    for (const [id, d] of dessins) if (!ids.has(id)) { d.el.remove(); dessins.delete(id); historique.delete(id); } // feuilles retirées
    for (const o of etat.feuilles) {
      let d = dessins.get(o.id);
      if (!d) { d = creerDessin(o); dessins.set(o.id, d); }
      if (d.refTraits !== o.traits) refaireTraits(o, d);
      if (d.refTextes !== o.textes) refaireTextes(o, d);
      placer(o, d);
    }
    if (choisi !== null && !ids.has(choisi)) choisi = null; // la sélection a disparu
    majBarre();
  };
  const modifie = (): void => { synchroniser(); f.sauver(); }; // après un changement des données
  const choisir = (id: string | null): void => { if (choisi === id) return; choisi = id; synchroniser(); if (id === null && document.activeElement instanceof HTMLElement && document.activeElement.classList.contains('bf-texte')) document.activeElement.blur(); };
  const tournerChoisie = (sens: 1 | -1): void => { const o = trouver(choisi); if (o) { const n = tourner(o, sens); remplacer(n); modifie(); f.cadrer(rectFeuille(n)); } }; // la feuille tournée est recadrée (portrait ↔ paysage)

  // Ouvre une case de texte à l'endroit touché (point de la page).
  const ajouterTexte = (o: ObjetFeuille, p: { x: number; y: number }): void => {
    if (o.textes.length >= TEXTES_MAX) { showToast('Trop de textes sur cette feuille.', 'error'); return; }
    retenir(o); const taille = TAILLES_TEXTE[epaisseur] ?? 28; // état gardé pour « Annuler »
    const t: TexteFeuille = { id: crypto.randomUUID(), x: Math.min(Math.max(8, p.x), FEUILLE_L - 140), y: Math.min(Math.max(0, Math.floor(p.y / CARREAU) * CARREAU), FEUILLE_H - CARREAU * 2), texte: '', taille, encre };
    remplacer({ ...o, textes: [...o.textes, t] }); synchroniser(); f.sauver();
    dessins.get(o.id)?.page.querySelector<HTMLTextAreaElement>(`.bf-texte[data-id="${t.id}"]`)?.focus(); // prêt à taper
  };

  // Un toucher bref (sans mouvement) : le premier choisit la feuille, le second tout près ouvre une case de texte.
  const toucher = (o: ObjetFeuille, cx: number, cy: number): void => {
    const maintenant = performance.now(); const d = dernierTap;
    if (d && d.id === o.id && maintenant - d.t <= DELAI_TAP && Math.hypot(cx - d.x, cy - d.y) <= 24) { dernierTap = null; choisir(o.id); ajouterTexte(trouver(o.id) ?? o, page(o, cx, cy)); return; } // double-clic : case de texte
    dernierTap = { t: maintenant, x: cx, y: cy, id: o.id }; choisir(o.id); // premier toucher
  };

  // ---- Menu radial (appui long, clic droit) ----
  const entrees = (id: string): EntreeRadial[] => {
    const o = trouver(id); if (!o) return [];
    return [
      { libelle: choisi === id ? 'Terminer' : 'Choisir', signe: choisi === id ? '✓' : '✎', action: () => choisir(choisi === id ? null : id) },
      { libelle: 'Tourner', signe: '⟳', action: () => { const c = trouver(id); if (c) { const n = tourner(c, 1); remplacer(n); modifie(); f.cadrer(rectFeuille(n)); } } },
      { libelle: 'Plein écran', signe: '⤢', action: () => { const c = trouver(id); if (c) f.cadrer(rectFeuille(c)); } },
      { libelle: 'Devant', signe: '▲', action: () => { etat.feuilles = ordreFeuille(etat.feuilles, id, f.zExtremes().max + 1); modifie(); } },
      { libelle: 'Derrière', signe: '▼', action: () => { etat.feuilles = ordreFeuille(etat.feuilles, id, f.zExtremes().min - 1); modifie(); } },
      { libelle: 'Vider', signe: '⌧', danger: true, action: () => { const c = trouver(id); if (c) { retenir(c); remplacer(vider(c)); modifie(); } } }, // « Annuler » la rend
      { libelle: 'Retirer', signe: '🗑', danger: true, action: () => { etat.feuilles = retirerFiche(etat.feuilles, id); if (choisi === id) choisi = null; modifie(); } },
    ];
  };

  // ---- Gestes sur une feuille ----
  const creerDessin = (o: ObjetFeuille): Dessin => {
    const el = document.createElement('div'); el.className = 'objet-feuille'; el.dataset.feuilleId = o.id; // pas de data-objet-id : le double-clic de la table ne s'en mêle pas
    const pg = document.createElement('div'); pg.className = 'bf-page'; pg.style.width = `${FEUILLE_L}px`; pg.style.height = `${FEUILLE_H}px`;
    const svg = document.createElementNS(SVG, 'svg'); svg.setAttribute('class', 'bf-traits'); svg.setAttribute('viewBox', `0 0 ${FEUILLE_L} ${FEUILLE_H}`); svg.setAttribute('width', String(FEUILLE_L)); svg.setAttribute('height', String(FEUILLE_H));
    pg.append(svg); el.append(pg); monde.append(el);
    const poignee = document.createElement('div'); poignee.className = 'bf-poignee'; poignee.textContent = '✥'; poignee.title = 'Glisser pour déplacer la feuille'; poignee.setAttribute('aria-label', 'Déplacer la feuille'); el.append(poignee); // languette au-dessus de la feuille
    pg.style.clipPath = `path('${contourDechire()}')`; // bord gauche déchiré
    const d: Dessin = { el, page: pg, svg, refTraits: null, refTextes: null, poignee };
    let geste: { pid: number; mode: 'trait' | 'gomme' | 'deplacer'; trait?: Trait; chemin?: SVGPathElement; depart: { o: ObjetFeuille; x: number; y: number }; x0: number; y0: number; t0: number; deplace: boolean; efface: boolean } | null = null; // geste en cours
    let candidat: { pid: number; x: number; y: number; t: number } | null = null; // toucher possible (doigt ou souris qui laisse la table se déplacer)
    const point = (e: PointerEvent): { x: number; y: number } => { const cur = trouver(o.id) ?? o; return page(cur, e.clientX, e.clientY); }; // point de la page

    el.addEventListener('pointerdown', (e) => {
      const cur = trouver(o.id); if (!cur || e.button !== 0) return;
      const stylet = e.pointerType === 'pen'; const sur = e.target instanceof Element && e.target.closest('.bf-texte');
      if (sur && !stylet) { e.stopPropagation(); return; } // sur une case de texte : on la modifie (le doigt n'y déplace pas la table)
      const dessine = stylet || (e.pointerType === 'mouse' && choisi === cur.id && outil !== 'deplacer'); // qui dessine
      const deplace = !dessine && choisi === cur.id && outil === 'deplacer'; // qui déplace la feuille
      if (!dessine && !deplace) { // la table se déplace ; si le toucher reste bref, on choisit la feuille
        candidat = { pid: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
        if (e.pointerType !== 'pen') armerAppuiLong(e, (x, y, pid) => { candidat = null; ouvrirRadial(table, x, y, entrees(cur.id), pid); });
        return;
      }
      e.stopPropagation(); e.preventDefault(); el.setPointerCapture(e.pointerId); // ce geste est pour la feuille
      if (dessine && choisi !== cur.id) choisir(cur.id); // le stylet choisit la feuille
      const base = { pid: e.pointerId, depart: { o: cur, x: e.clientX, y: e.clientY }, x0: e.clientX, y0: e.clientY, t0: performance.now(), deplace: false, efface: false };
      if (deplace) { geste = { ...base, mode: 'deplacer' }; return; }
      const p = point(e);
      if (outil === 'gomme') { geste = { ...base, mode: 'gomme' }; gommerEn(p); return; }
      const t: Trait = { id: crypto.randomUUID(), encre, largeur: EPAISSEURS[epaisseur] ?? 2, pts: ajouterPoint([], p.x, p.y) }; // nouveau tracé
      const c = chemin(t); c.classList.add('en-cours'); svg.append(c); // dessiné en direct
      geste = { ...base, mode: 'trait', trait: t, chemin: c };
    });
    const gommerEn = (p: { x: number; y: number }): void => {
      const cur = trouver(o.id); if (!cur || !geste) return;
      const reste = gommer(cur.traits, p.x, p.y, RAYON_GOMME); if (reste === cur.traits) return; // rien de touché
      if (!geste.efface) { retenir(cur); geste.efface = true; } // un seul pas d'annulation par coup de gomme
      remplacer({ ...cur, traits: reste }); synchroniser(); f.sauver();
    };
    el.addEventListener('pointermove', (e) => {
      if (!geste || e.pointerId !== geste.pid) return;
      if (geste.mode === 'deplacer') { // la feuille suit le doigt
        const dx = (e.clientX - geste.depart.x) / zoom(), dy = (e.clientY - geste.depart.y) / zoom();
        if (Math.hypot(e.clientX - geste.x0, e.clientY - geste.y0) > 6) geste.deplace = true;
        const n = deplacerFiche(geste.depart.o, dx, dy); const cur = trouver(o.id); if (cur) { remplacer({ ...cur, x: n.x, y: n.y }); placer(trouver(o.id) ?? cur, d); f.sauver(); } return;
      }
      const evts = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : []; // tous les points du stylet entre deux images
      for (const ev of evts.length ? evts : [e]) {
        const p = point(ev);
        if (geste.mode === 'gomme') gommerEn(p);
        else if (geste.trait && geste.chemin) { geste.trait.pts = ajouterPoint(geste.trait.pts, p.x, p.y); geste.chemin.setAttribute('d', cheminTrait(geste.trait.pts)); }
      }
    });
    const fin = (e: PointerEvent, annule: boolean): void => {
      if (!geste || e.pointerId !== geste.pid) return;
      const g = geste; geste = null; g.chemin?.remove();
      if (g.mode === 'deplacer') { if (!g.deplace && !annule) toucher(trouver(o.id) ?? o, e.clientX, e.clientY); return; } // un simple toucher compte pour le double-clic
      const cur = trouver(o.id); if (!cur || annule) { synchroniser(); return; }
      const bref = performance.now() - g.t0 <= DELAI_TAP;
      if (g.mode === 'trait' && g.trait) {
        if (longueur(g.trait.pts) < 3 && bref) { toucher(cur, e.clientX, e.clientY); return; } // juste un toucher : pas de tracé (double toucher = texte)
        if (cur.traits.length >= TRAITS_MAX) { showToast('Trop de tracés sur cette feuille.', 'error'); return; }
        retenir(cur); remplacer({ ...cur, traits: [...cur.traits, g.trait] }); modifie(); // tracé gardé
      } else if (g.mode === 'gomme' && !g.efface && bref) toucher(cur, e.clientX, e.clientY);
    };
    el.addEventListener('pointerup', (e) => fin(e, false)); el.addEventListener('pointercancel', (e) => fin(e, true));
    // Un doigt ou une souris qui n'a pas bougé : toucher bref (la table a pu capturer le pointeur, d'où l'écoute sur la fenêtre).
    window.addEventListener('pointermove', (e) => { if (candidat && e.pointerId === candidat.pid && Math.hypot(e.clientX - candidat.x, e.clientY - candidat.y) > 8) candidat = null; }, true);
    window.addEventListener('pointerup', (e) => {
      const c = candidat; candidat = null;
      if (!c || e.pointerId !== c.pid || performance.now() - c.t > DELAI_TAP || radialOuvert()) return;
      const cur = trouver(o.id); if (cur) toucher(cur, e.clientX, e.clientY);
    }, true);
    window.addEventListener('pointercancel', (e) => { if (candidat && e.pointerId === candidat.pid) candidat = null; }, true);
    el.addEventListener('contextmenu', (e) => { // clic droit : menu radial
      if (e.target instanceof Element && e.target.closest('.bf-texte')) return; // menu du navigateur dans un texte (copier/coller)
      e.preventDefault(); if (!radialOuvert()) ouvrirRadial(table, e.clientX, e.clientY, entrees(o.id));
    });
    // Poignée : un doigt, le stylet ou la souris déplace la feuille ; un simple toucher la choisit.
    let glisse: { pid: number; x: number; y: number; ox: number; oy: number; bouge: boolean } | null = null;
    poignee.addEventListener('pointerdown', (e) => {
      const cur = trouver(o.id); if (!cur || e.button !== 0) return;
      e.stopPropagation(); e.preventDefault(); poignee.setPointerCapture(e.pointerId); glisse = { pid: e.pointerId, x: e.clientX, y: e.clientY, ox: cur.x, oy: cur.y, bouge: false };
    });
    poignee.addEventListener('pointermove', (e) => {
      if (!glisse || e.pointerId !== glisse.pid) return;
      if (Math.hypot(e.clientX - glisse.x, e.clientY - glisse.y) > 4) glisse.bouge = true;
      const cur = trouver(o.id); if (!cur) return;
      const n = deplacerFiche({ x: glisse.ox, y: glisse.oy }, (e.clientX - glisse.x) / zoom(), (e.clientY - glisse.y) / zoom());
      remplacer({ ...cur, x: n.x, y: n.y }); placer(trouver(o.id) ?? cur, d); f.sauver();
    });
    const finPoignee = (e: PointerEvent): void => { if (!glisse || e.pointerId !== glisse.pid) return; const g = glisse; glisse = null; if (!g.bouge) choisir(o.id); };
    poignee.addEventListener('pointerup', finPoignee); poignee.addEventListener('pointercancel', () => { glisse = null; });
    return d;
  };

  // Pose une feuille vierge à sa taille de départ (au point donné, sinon au centre de ce qu'on voit) et la choisit.
  const creer = (centre?: { x: number; y: number }): void => {
    const avant = etat.feuilles.length; const c = f.centreVisible(); const id = crypto.randomUUID();
    etat.feuilles = poserFeuille(etat.feuilles, id, centre ?? { x: c.x, y: c.y }, f.zExtremes().max, echelleDepart(c.largeur, f.hauteurVisible()));
    if (etat.feuilles.length === avant) { showToast('Trop de feuilles sur la table.', 'error'); return; } // plafond
    choisi = id; outil = 'stylo'; modifie(); // dessinée, choisie, sauvée
  };

  // L'outil de la table : toucher = feuille au centre ; glisser = la feuille (fantôme) suit le doigt et se pose là où on lâche.
  const brancherOutil = (b: HTMLElement): void => {
    b.style.touchAction = 'none'; // le doigt glisse sans faire défiler
    b.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const x0 = e.clientX, y0 = e.clientY; let fantome: HTMLElement | null = null; const id = e.pointerId;
      const bouge = (ev: PointerEvent): void => {
        if (ev.pointerId !== id) return;
        if (!fantome && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8) { // commence à glisser : le fantôme montre la place de la feuille
          const c = f.centreVisible(); const d = dimensions(0, echelleDepart(c.largeur, f.hauteurVisible())); fantome = document.createElement('div'); fantome.className = 'bf-fantome';
          fantome.style.width = `${d.w * zoom()}px`; fantome.style.height = `${d.h * zoom()}px`; document.body.append(fantome);
        }
        if (fantome) { fantome.style.left = `${ev.clientX}px`; fantome.style.top = `${ev.clientY}px`; }
      };
      const fin = (ev: PointerEvent): void => {
        if (ev.pointerId !== id) return;
        window.removeEventListener('pointermove', bouge); window.removeEventListener('pointerup', fin); window.removeEventListener('pointercancel', annule);
        if (!fantome) return; // simple toucher : le clic fait le travail
        fantome.remove(); fantome = null; suppression = true; window.setTimeout(() => { suppression = false; }, 0); // le clic qui suit le lâcher ne pose pas une 2e feuille
        const r = table.getBoundingClientRect(); if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) return; // lâchée hors de la table
        creer(canevas(ev.clientX, ev.clientY));
      };
      const annule = (ev: PointerEvent): void => { if (ev.pointerId === id) { fantome?.remove(); fantome = null; window.removeEventListener('pointermove', bouge); window.removeEventListener('pointerup', fin); window.removeEventListener('pointercancel', annule); } };
      window.addEventListener('pointermove', bouge); window.addEventListener('pointerup', fin); window.addEventListener('pointercancel', annule);
    });
    b.addEventListener('click', () => { if (!suppression) creer(); }); // toucher : au centre de la vue
  };
  let suppression = false; // vrai juste après un glisser-déposer

  // Clavier : Échap termine (sauf pendant une saisie).
  document.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape' && choisi) choisir(null);
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && choisi) { e.preventDefault(); annuler(); }
  });

  synchroniser(); // premier dessin
  return { creer, brancherOutil, redessiner: () => { for (const o of etat.feuilles) { const d = dessins.get(o.id); if (d) placer(o, d); } }, deselectionner: () => choisir(null) };
}
