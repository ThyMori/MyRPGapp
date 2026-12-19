// Fiche « Voyage » : un journal de voyage redessiné en HTML/CSS/SVG (aucune image du modèle n'est copiée), sur une feuille de 1100 × 851 unités.
// Même approche que la fiche de personnage : zones à remplir en écriture manuscrite, taille de l'écriture qui s'adapte, enregistrement à chaque changement.
// Tout texte passe par textContent ou .value.
import { nomsPjSurTable } from '../state/pjSurTable'; // PJ posés sur la table
import { FATIGUE_MAX, HEX_COLONNES, HEX_TOTAL, MAX_EVENEMENTS, ajouterEvenement, evenementsDe, basculerHexagone, centreHexagone, fatigueApresToucher, retirerEvenement, NB_EVENEMENTS, type FicheVoyage } from '../pj/voyage'; // données
import { ROLES } from '../pj/voyageRoles'; // rôles de voyage (base et Arpenteur)
import { aideDe } from '../pj/anneauChoix'; // rappel d'un choix
import { cheminPoints, graineDe, hachures, hexagoneMain, traitCrayon } from '../table/croquis'; // traits au crayon
import { el } from './dom'; // éléments
import { showToast } from './toast'; // messages

export const VOYAGE_L = 1100; // largeur de la feuille (unités)
export const VOYAGE_H = 851; // hauteur de la feuille
const NS = 'http://www.w3.org/2000/svg'; // espace de noms SVG

export interface OptionsVoyage { fiche: FicheVoyage; enregistrer: (f: FicheVoyage) => void; echelle?: () => number } // echelle : échelle de la feuille à l'écran (pour garder les menus lisibles)
export interface FeuilleVoyage { feuille: HTMLElement; demarrer: () => void; fermer: (garder?: boolean) => void }

// Construit la feuille. Elle n'est pas attachée : l'appelant la place, puis appelle demarrer().
export function creerFeuilleVoyage(o: OptionsVoyage): FeuilleVoyage {
  const f = o.fiche; // le voyage édité (modifié sur place puis enregistré)
  let minuteur: number | undefined; // enregistrement différé
  const rafraichir: (() => void)[] = []; // recalculs d'affichage
  const changer = (): void => { f.modifie = Date.now(); window.clearTimeout(minuteur); minuteur = window.setTimeout(() => o.enregistrer(f), 300); for (const r of rafraichir) r(); };
  const feuille = el('div', 'fiche-feuille fiche-voyage'); feuille.style.width = `${VOYAGE_L}px`; feuille.style.height = `${VOYAGE_H}px`;
  // Entrée valide la case en cours ; dans une zone multiligne : Ctrl/Cmd + Entrée valide.
  feuille.addEventListener('keydown', (e) => {
    const c = e.target; if (e.key !== 'Enter') return;
    if (c instanceof HTMLInputElement || (c instanceof HTMLTextAreaElement && (e.ctrlKey || e.metaKey))) { e.preventDefault(); (c as HTMLElement).blur(); }
  });
  // Ajuste la taille de l'écriture pour que tout rentre (minimum lisible).
  const ajusteurs: (() => void)[] = [];
  const adapter = (e: HTMLInputElement | HTMLTextAreaElement, min = 11, liste: (() => void)[] = ajusteurs): void => {
    const fn = (): void => {
      const base = Number(e.dataset.base ?? (e.dataset.base = String(Number.parseFloat(getComputedStyle(e).fontSize) || 20)));
      const zoneTexte = e instanceof HTMLTextAreaElement; let t = base;
      const trop = (): boolean => (zoneTexte ? e.scrollHeight > e.clientHeight + 1 : e.scrollWidth > e.clientWidth + 1);
      for (;;) { e.style.fontSize = `${t}px`; if (zoneTexte) e.style.setProperty('--lh', `${Math.max(14, Math.round(t * 1.2))}px`); if (!trop() || t <= min) break; t -= 1; }
    };
    e.addEventListener('input', fn); liste.push(fn);
  };
  // — Placement (coordonnées de la feuille) —
  const poser = <T extends HTMLElement | SVGElement>(e: T, x: number, y: number, w?: number, h?: number, parent: HTMLElement = feuille): T => {
    e.style.position = 'absolute'; e.style.left = `${x}px`; e.style.top = `${y}px`; if (w !== undefined) e.style.width = `${w}px`; if (h !== undefined) e.style.height = `${h}px`; parent.append(e); return e;
  };
  const texte = (t: string, x: number, y: number, classe = 'fp-lib', w?: number, parent?: HTMLElement): HTMLElement => poser(el('span', classe, t), x, y, w, undefined, parent);
  const trait = (x: number, y: number, w: number, h: number): void => { poser(el('div', 'fp-trait'), x, y, w, h); };
  const champ = (x: number, y: number, w: number, lire: () => string, ecrire: (v: string) => void, nom: string, max = 60, classe = '', parent?: HTMLElement, liste = ajusteurs): HTMLInputElement => {
    const i = el('input', 'fp-champ' + classe); i.type = 'text'; i.maxLength = max; i.value = lire(); i.setAttribute('aria-label', nom); i.spellcheck = false;
    i.addEventListener('input', () => { ecrire(i.value); changer(); }); adapter(i, 11, liste); return poser(i, x, y, w, 24, parent);
  };
  const zone = (x: number, y: number, w: number, h: number, lire: () => string, ecrire: (v: string) => void, nom: string): HTMLTextAreaElement => {
    const t = el('textarea', 'fp-zone'); t.maxLength = 4000; t.value = lire(); t.setAttribute('aria-label', nom); t.spellcheck = false;
    t.addEventListener('input', () => { ecrire(t.value); changer(); }); adapter(t); return poser(t, x, y, w, h);
  };

  // — Rôle de voyage : saisie libre + chevron qui ouvre la liste (règles de base et Arpenteur) —
  const ech = (): number => (o.echelle ? o.echelle() : 1);
  let menuOuvert: HTMLElement | null = null;
  const fermerMenu = (): void => { menuOuvert?.remove(); menuOuvert = null; };
  const ac = new AbortController(); // retire les écouteurs du document à la fermeture
  document.addEventListener('pointerdown', (e) => { if (menuOuvert && e.target instanceof Node && !menuOuvert.contains(e.target) && !(e.target instanceof HTMLElement && e.target.classList.contains('fp-fleche'))) fermerMenu(); }, { capture: true, signal: ac.signal });
  function ligneRole(x: number, y: number, w: number, lire: () => string, ecrire: (v: string) => void, nom: string, choix: () => { nom: string; aide: string }[] = () => ROLES, aideFixe = false, larg = 350): void {
    const c = champ(x, y, w, lire, ecrire, nom, aideFixe ? 40 : 30, ' fp-petit'); c.style.paddingRight = '16px';
    const infobulle = (): void => { if (!aideFixe) c.title = aideDe(ROLES, lire(), false); }; infobulle(); c.addEventListener('input', infobulle);
    const b = poser(el('button', 'fp-fleche'), x + w - 16, y, 16, 24); b.type = 'button'; b.setAttribute('aria-label', `Choisir : ${nom}`);
    const sv = document.createElementNS(NS, 'svg'); sv.setAttribute('viewBox', '0 0 12 12'); sv.setAttribute('width', '10'); sv.setAttribute('height', '10'); const tr = document.createElementNS(NS, 'path'); tr.setAttribute('d', 'M1.5 3.5 6 8l4.5-4.5'); sv.append(tr); b.append(sv);
    b.addEventListener('click', () => {
      if (menuOuvert) { fermerMenu(); return; }
      const m = poser(el('div', 'fp-menu'), Math.min(x, VOYAGE_L - (larg + 10) / ech()), y + 27, larg); m.style.transformOrigin = '0 0'; m.style.transform = `scale(${1 / ech()})`; m.setAttribute('role', 'listbox'); menuOuvert = m;
      const liste = choix(); // propositions du moment
      if (liste.length === 0) { m.append(el('span', 'fp-option', 'Aucun PJ sur la table : écris le nom à la main.')); }
      for (const ch of liste) {
        const op = el('button', 'fp-option'); op.type = 'button'; op.title = ch.aide; op.setAttribute('role', 'option'); op.classList.toggle('actif', lire().trim().toLowerCase() === ch.nom.toLowerCase());
        op.append(el('strong', '', ch.nom), el('span', '', ch.aide));
        op.addEventListener('click', () => { c.value = ch.nom; ecrire(ch.nom); changer(); c.dispatchEvent(new Event('input')); fermerMenu(); }); m.append(op);
      }
    });
  }

  // — En-tête : nom du voyage —
  trait(30, 18, 1040, 2); trait(30, 22, 1040, 1);
  texte('VOYAGE', 40, 32, 'fp-titre');
  const nom = champ(130, 28, 560, () => f.nom, (v) => { f.nom = v.slice(0, 60); }, 'Nom du voyage', 60, ' fp-nom-voyage');
  nom.style.height = '30px';
  // — Carnet de route —
  trait(30, 66, 1040, 2);
  texte('Carnet de route', 40, 74, 'fp-titre');
  const carnet: [string, 'annee' | 'saison' | 'depart' | 'destination' | 'duree'][] = [['Année', 'annee'], ['Saison', 'saison'], ['Départ de', 'depart'], ['Destination', 'destination'], ['Durée du voyage', 'duree']];
  carnet.forEach(([lib, cle], i) => { texte(lib, 40, 98 + i * 38, 'fp-lib fp-lib-gras'); champ(40, 110 + i * 38, 150, () => f[cle], (v) => { f[cle] = v; }, lib, 40, ' fp-petit'); });
  poser(el('div', 'fp-trait'), 198, 72, 2, 218);
  // — La Compagnie —
  texte('La Compagnie', 210, 74, 'fp-titre');
  texte('Nom', 210, 98, 'fp-lib fp-lib-gras'); texte('Rôle de Voyage', 326, 98, 'fp-lib fp-lib-gras'); texte('Fatigue du Voyage', 408, 98, 'fp-lib fp-lib-gras');
  f.compagnie.forEach((m, i) => {
    const y = 116 + i * 29;
    ligneRole(210, y, 110, () => m.nom, (v) => { m.nom = v; }, `Compagnie ${i + 1} : nom (PJ de la table ou saisie libre)`, () => nomsPjSurTable().map((n) => ({ nom: n, aide: 'PJ sur la table' })), true, 200); // liste des PJ posés + saisie libre
    ligneRole(324, y, 78, () => m.role, (v) => { m.role = v; }, `Compagnie ${i + 1} : rôle de voyage`);
    const cases: HTMLButtonElement[] = []; // dix cases de fatigue
    for (let n = 1; n <= FATIGUE_MAX; n++) {
      const b = el('button', 'fp-case-fatigue'); b.type = 'button'; b.setAttribute('aria-label', `Compagnie ${i + 1} : fatigue ${n}`);
      b.addEventListener('click', () => { m.fatigue = fatigueApresToucher(m.fatigue, n); changer(); });
      poser(b, 408 + (n - 1) * 13.5, y + 6, 12, 12); cases.push(b);
    }
    rafraichir.push(() => cases.forEach((b, k) => { b.classList.toggle('plein', k < m.fatigue); b.setAttribute('aria-pressed', String(k < m.fatigue)); }));
  });
  poser(el('div', 'fp-trait'), 546, 72, 2, 218);
  // — Poneys et Chevaux —
  texte('Poneys et Chevaux', 558, 74, 'fp-titre');
  texte('Nom', 558, 98, 'fp-lib fp-lib-gras'); texte('Vigueur', 664, 98, 'fp-lib fp-lib-gras');
  f.montures.forEach((m, i) => {
    const y = 116 + i * 29;
    champ(558, y, 100, () => m.nom, (v) => { m.nom = v; }, `Monture ${i + 1} : nom`, 40, ' fp-petit');
    champ(662, y, 56, () => m.vigueur, (v) => { m.vigueur = v; }, `Monture ${i + 1} : vigueur`, 8, ' fp-petit');
  });
  poser(el('div', 'fp-trait'), 726, 72, 2, 218);
  // — Journal —
  texte('Journal', 738, 74, 'fp-titre');
  zone(738, 98, 332, 190, () => f.journal, (v) => { f.journal = v; }, 'Journal');
  // — Itinéraire : carte d'hexagones tracés à la main ; un toucher marque l'étape (numérotée dans l'ordre), un second la retire ; le trait d'étapes est tiré au crayon —
  trait(30, 298, 1040, 2);
  texte('Itinéraire', 40, 306, 'fp-titre');
  const lienCarte = texte('', 150, 310, 'fp-lib fp-lib-ital'); // rappel du tracé dessiné sur une carte
  rafraichir.push(() => { lienCarte.textContent = f.trace ? `Tracé sur « ${f.trace.nom} » · ${f.trace.hexagones} hexagones${f.trace.distance ? ` · ${f.trace.distance}` : ''}` : ''; });
  const R = 24; const largeur = Math.sqrt(3) * R; // rayon d'un hexagone, largeur
  const svgL = largeur * (HEX_COLONNES + 0.5); const svgH = R * (1.5 * 13 + 0.5); // taille de la carte
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', `0 0 ${svgL} ${svgH}`); svg.setAttribute('class', 'fp-hex-carte'); svg.setAttribute('role', 'group'); svg.setAttribute('aria-label', "Carte de l'itinéraire : touche un hexagone pour marquer une étape");
  const graine = graineDe(f.id); // le même tremblé à chaque affichage
  const cellules: { g: SVGGElement; t: SVGTextElement; ev: SVGTextElement }[] = [];
  const centres = Array.from({ length: HEX_TOTAL }, (_, i) => centreHexagone(i, R));
  for (let i = 0; i < HEX_TOTAL; i++) {
    const c = centres[i]; const g = document.createElementNS(NS, 'g'); g.setAttribute('class', 'fp-hex'); g.dataset.hex = String(i);
    const p = document.createElementNS(NS, 'path'); p.setAttribute('d', cheminPoints(hexagoneMain(c.x, c.y, R, graine + i * 31), true)); // contour irrégulier
    const h = document.createElementNS(NS, 'path'); h.setAttribute('class', 'fp-hex-hachure'); h.setAttribute('d', hachures(c.x, c.y, R, graine + i * 17)); // coups de crayon (case marquée)
    const t = document.createElementNS(NS, 'text'); t.setAttribute('x', c.x.toFixed(1)); t.setAttribute('y', (c.y + 6).toFixed(1)); t.setAttribute('text-anchor', 'middle');
    const ev = document.createElementNS(NS, 'g'); ev.setAttribute('class', 'fp-hex-evt'); // pastille d'événement (numéro) en haut à droite de la case
    const rond = document.createElementNS(NS, 'path'); rond.setAttribute('d', cheminPoints(traitCrayon(Array.from({ length: 13 }, (_, q) => ({ x: c.x + R * 0.5 + 8 * Math.cos((q / 12) * 2 * Math.PI), y: c.y - R * 0.55 + 8 * Math.sin((q / 12) * 2 * Math.PI) })), 0.5, 4, graine + i)));
    const te = document.createElementNS(NS, 'text'); te.setAttribute('x', (c.x + R * 0.5).toFixed(1)); te.setAttribute('y', (c.y - R * 0.55 + 3.5).toFixed(1)); te.setAttribute('text-anchor', 'middle'); ev.append(rond, te);
    g.append(p, h, t, ev); svg.append(g); cellules.push({ g, t, ev: te });
  }
  const route = document.createElementNS(NS, 'path'); route.setAttribute('class', 'fp-hex-route'); route.setAttribute('fill', 'none'); route.setAttribute('pointer-events', 'none'); svg.append(route); // trait des étapes, au-dessus des cases
  const route2 = document.createElementNS(NS, 'path'); route2.setAttribute('class', 'fp-hex-route fp-hex-route2'); route2.setAttribute('fill', 'none'); route2.setAttribute('pointer-events', 'none'); svg.append(route2);
  // Toucher un hexagone : si des événements y sont assignés, la colonne défile jusqu'au premier ; sinon, SEULEMENT pour un voyage sans tracé de carte, marque ou retire l'étape
  // (le tracé d'un voyage dessiné sur une carte se change sur la carte). Les événements se placent en les glissant sur l'hexagone (voir plus bas).
  svg.addEventListener('click', (e) => {
    const g = e.target instanceof Element ? e.target.closest<SVGGElement>('.fp-hex') : null; if (!g) return;
    const hex = Number(g.dataset.hex); const ici = evenementsDe(f.evenements, hex);
    if (ici.length > 0 && f.itineraire.includes(hex)) { zoneEv.scrollTop = ici[0] * 85; return; }
    if (!f.trace) { f.itineraire = basculerHexagone(f.itineraire, hex); changer(); }
  });
  rafraichir.push(() => {
    cellules.forEach((c, i) => { const rang = f.itineraire.indexOf(i); c.g.classList.toggle('marque', rang >= 0); c.t.textContent = rang >= 0 ? String(rang + 1) : '';
      const ici = rang >= 0 ? evenementsDe(f.evenements, i) : []; c.g.classList.toggle('evenement', ici.length > 0); c.ev.textContent = ici.length === 0 ? '' : ici.length === 1 ? String(ici[0] + 1) : `${ici[0] + 1}+`; });
    const pts = f.itineraire.map((i) => centres[i]);
    route.setAttribute('d', cheminPoints(traitCrayon(pts, 1.6, 9, graine + 1))); route2.setAttribute('d', cheminPoints(traitCrayon(pts, 2.2, 11, graine + 2))); // deux passes de crayon
  });
  poser(svg as unknown as HTMLElement, 36, 330, 856, 856 * svgH / svgL);
  poser(el('div', 'fp-trait'), 898, 298, 2, 518);
  // — Événements : six imprimés, on peut en ajouter (+) et retirer ceux qu'on a ajoutés (×) ; la colonne défile —
  const zoneEv = poser(el('div', 'fp-evenements'), 904, 300, 188, 516); zoneEv.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true }); // la molette fait défiler la colonne, pas la table
  const ajusteursEv: (() => void)[] = [];
  // Glisser un événement sur un hexagone de l'itinéraire pour l'y assigner ; le relâcher dans la colonne des événements le détache. Reglisser réassigne.
  const glisserEvenement = (poignee: HTMLElement, i: number): void => {
    poignee.style.touchAction = 'none';
    poignee.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return; e.preventDefault();
      const x0 = e.clientX, y0 = e.clientY; let fantome: HTMLElement | null = null; let cible: Element | null = null;
      const hexSous = (x: number, y: number): SVGGElement | null => { const q = document.elementFromPoint(x, y)?.closest<SVGGElement>('.fp-hex.marque') ?? null; return q && feuille.contains(q) ? q : null; };
      const bouge = (ev: PointerEvent): void => {
        if (ev.pointerId !== e.pointerId) return;
        if (!fantome && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 6) { fantome = el('div', 'fp-evt-fantome', `Événement ${i + 1}`); (feuille.closest('dialog') ?? document.body).append(fantome); }
        if (!fantome) return;
        fantome.style.left = `${ev.clientX}px`; fantome.style.top = `${ev.clientY}px`;
        const h = hexSous(ev.clientX, ev.clientY); if (h !== cible) { cible?.classList.remove('cible'); h?.classList.add('cible'); cible = h; } // l'hexagone visé s'allume
      };
      const fin = (ev: PointerEvent): void => {
        if (ev.pointerId !== e.pointerId) return;
        window.removeEventListener('pointermove', bouge); window.removeEventListener('pointerup', fin, true); window.removeEventListener('pointercancel', fin, true);
        const glisse = fantome !== null; fantome?.remove(); cible?.classList.remove('cible'); cible = null;
        if (!glisse || ev.type === 'pointercancel') return;
        const h = hexSous(ev.clientX, ev.clientY); const ev0 = f.evenements[i]; if (!ev0) return;
        if (h) { ev0.hex = Number(h.dataset.hex); changer(); dessinerEvenements(); for (const a of ajusteursEv) a(); }
        else if (document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.fp-evenements') === zoneEv && ev0.hex !== null) { ev0.hex = null; changer(); dessinerEvenements(); for (const a of ajusteursEv) a(); showToast('Événement détaché de l’itinéraire.', 'ok'); }
        else showToast('Lâche l’événement sur une étape marquée de l’itinéraire.', 'info');
      };
      window.addEventListener('pointermove', bouge); window.addEventListener('pointerup', fin, true); window.addEventListener('pointercancel', fin, true);
    });
  };
  const dessinerEvenements = (): void => {
    zoneEv.replaceChildren(); ajusteursEv.length = 0;
    f.evenements.forEach((ev, i) => {
      const y0 = 4 + i * 85;
      const rangEv = ev.hex !== null ? f.itineraire.indexOf(ev.hex) : -1; // étape de l'itinéraire où il a lieu
      const poignee = poser(el('button', 'fp-titre fp-evt-poignee', `Événement ${i + 1}${rangEv >= 0 ? ` · étape ${rangEv + 1}` : ''}`), 6, y0 - 2, 140, 22, zoneEv); poignee.type = 'button';
      poignee.title = "Glisse sur un hexagone de l'itinéraire pour y placer l'événement (lâche-le dans cette colonne pour le détacher)"; poignee.setAttribute('aria-label', `Placer l’événement ${i + 1} sur un hexagone`);
      glisserEvenement(poignee, i);
      if (i >= NB_EVENEMENTS) { const x = el('button', 'fp-pas fp-evenement-retrait'); x.type = 'button'; x.textContent = '×'; x.title = 'Retirer cet événement'; x.setAttribute('aria-label', `Retirer l’événement ${i + 1}`); x.addEventListener('click', () => { f.evenements = retirerEvenement(f.evenements, i); changer(); dessinerEvenements(); for (const a of ajusteursEv) a(); }); poser(x, 150, y0 - 1, 22, 22, zoneEv); }
      ([['Cible', 'cible'], ['Événement', 'evenement'], ['Conséquence', 'consequence']] as const).forEach(([lib, cle], k) => {
        texte(lib, 6, y0 + 25 + k * 18, 'fp-lib fp-lib-petit', undefined, zoneEv);
        const c = champ(74, y0 + 22 + k * 18, 92, () => ev[cle], (v) => { ev[cle] = v; }, `Événement ${i + 1} : ${lib}`, 120, ' fp-petit', zoneEv, ajusteursEv); c.style.height = '20px';
      });
    });
    const plus = el('button', 'fp-ajout-evenement'); plus.type = 'button'; plus.textContent = '+ Événement'; plus.disabled = f.evenements.length >= MAX_EVENEMENTS;
    plus.addEventListener('click', () => { f.evenements = ajouterEvenement(f.evenements); changer(); dessinerEvenements(); for (const a of ajusteursEv) a(); zoneEv.scrollTop = zoneEv.scrollHeight; });
    poser(plus, 6, 4 + f.evenements.length * 85 + 2, 160, 30, zoneEv);
    const fin = el('div', ''); poser(fin, 0, 4 + f.evenements.length * 85 + 40, 1, 1, zoneEv); // donne de la place sous le bouton
  };
  dessinerEvenements();
  poser(el('div', 'fp-pied'), 30, 826, 1040, 2);
  for (const r of rafraichir) r(); // premier calcul
  return {
    feuille,
    demarrer: () => { for (const a of ajusteurs) a(); for (const a of ajusteursEv) a(); for (const r of rafraichir) r(); },
    fermer: (garder = true) => { window.clearTimeout(minuteur); if (garder) o.enregistrer(f); fermerMenu(); ac.abort(); },
  };
}

// Ouvre le voyage en grand. Rend une promesse résolue à la fermeture.
export function ouvrirVoyage(o: OptionsVoyage): Promise<void> {
  return new Promise((fini) => {
    const d = el('dialog', 'visionneuse fiche-pdf'); // plein écran
    const tete = el('div', 'visionneuse-tete');
    const titre = el('strong', 'fiche-barre-titre', `Voyage — ${o.fiche.nom}`);
    const moins = el('button', 'btn', '−'); moins.type = 'button'; moins.setAttribute('aria-label', 'Réduire la fiche');
    const plus = el('button', 'btn', '+'); plus.type = 'button'; plus.setAttribute('aria-label', 'Agrandir la fiche');
    const ajuster = el('button', 'btn', 'Ajuster'); ajuster.type = 'button';
    const fermer = el('button', 'btn btn-primary', 'Fermer'); fermer.type = 'button'; fermer.autofocus = true;
    fermer.addEventListener('click', () => d.close());
    tete.append(titre, moins, plus, ajuster, fermer);
    const zoneDefile = el('div', 'fiche-defile'); const cadre = el('div', 'fiche-cadre'); let echelle = 1;
    const m = creerFeuilleVoyage({ fiche: o.fiche, enregistrer: (x) => { titre.textContent = `Voyage — ${x.nom}`; o.enregistrer(x); }, echelle: () => echelle });
    cadre.append(m.feuille); zoneDefile.append(cadre); d.append(tete, zoneDefile);
    const regler = (e: number): void => { echelle = Math.min(2.5, Math.max(0.3, e)); m.feuille.style.transform = `scale(${echelle})`; cadre.style.width = `${VOYAGE_L * echelle}px`; cadre.style.height = `${VOYAGE_H * echelle}px`; };
    const ajusterLargeur = (): void => regler(Math.max(0.5, (zoneDefile.clientWidth - 16) / VOYAGE_L));
    moins.addEventListener('click', () => regler(echelle / 1.25)); plus.addEventListener('click', () => regler(echelle * 1.25)); ajuster.addEventListener('click', ajusterLargeur);
    document.body.append(d);
    d.addEventListener('close', () => { m.fermer(); d.remove(); fini(); });
    d.showModal(); ajusterLargeur(); m.demarrer();
  });
}
