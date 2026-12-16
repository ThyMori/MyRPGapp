// Menu radial : des boutons en couronne autour d'un point (appui long sur un objet de la table, ou clic droit).
// On peut le choisir de deux façons : garder le doigt posé, glisser vers un bouton et lever ; ou lever puis toucher un bouton.
// La géométrie (places, bouton visé) est dans src/table/radial.ts (pure, testée) ; ici il n'y a que le dessin et les événements.
import { RAYON_EXTERIEUR, RAYON_INTERIEUR, centreRadial, indiceVise, positionsRadial, trace_part } from '../table/radial'; // géométrie

// Un bouton du menu : un libellé court, un signe, et soit une action, soit un sous-menu.
export interface EntreeRadial {
  libelle: string; // mot court affiché sous le signe
  signe: string; // petit signe (un caractère)
  action?: () => void; // ce que fait le bouton
  sous?: EntreeRadial[]; // sous-menu (remplace la couronne ; le centre ramène en arrière)
  danger?: boolean; // action destructive : bouton rouge
}

let racine: HTMLElement | null = null; // menu ouvert
let nettoyage: (() => void) | null = null; // retire les écouteurs du menu ouvert

// Le menu est-il ouvert ?
export function radialOuvert(): boolean {
  return racine !== null;
}

// Ferme le menu.
export function fermerRadial(): void {
  nettoyage?.(); // retire les écouteurs
  nettoyage = null; // plus rien à nettoyer
  racine?.remove(); // retire le dessin
  racine = null; // fermé
}

// Ouvre le menu autour du point (clientX, clientY) de l'écran. `pointeur` : le doigt encore posé (glisser-lever choisit un bouton).
export function ouvrirRadial(surface: HTMLElement, clientX: number, clientY: number, entrees: EntreeRadial[], pointeur?: number): void {
  fermerRadial(); // un seul menu à la fois
  const r = surface.getBoundingClientRect(); // place de la surface
  const c = centreRadial(clientX - r.left, clientY - r.top, r.width, r.height); // centre ramené dans la surface
  const menu = document.createElement('div'); // menu
  menu.className = 'tb-radial'; // classe
  menu.setAttribute('role', 'menu'); // accessibilité
  menu.style.left = `${c.x}px`; // centre
  menu.style.top = `${c.y}px`; // centre
  surface.append(menu); // dans la surface
  racine = menu; // retenu
  let courant = entrees; // boutons affichés
  let visee: number | null = null; // part visée par le doigt posé
  let aVise = false; // le doigt a déjà visé une part
  let boutons: SVGElement[] = []; // boutons dessinés
  const pile: EntreeRadial[][] = []; // menus précédents
  let ignorerJusqua = pointeur !== undefined ? Infinity : 0; // le doigt qui ouvre le menu est encore posé (puis 400 ms après : le clic que le navigateur tactile envoie au lever tombe sur le centre du menu et le fermerait)
  const ignore = (): boolean => performance.now() < ignorerJusqua; // les clics sont-ils à ignorer ?

  // Active une entrée : sous-menu ou action (le menu se ferme avant l'action).
  const activer = (en: EntreeRadial): void => {
    if (en.sous) { pile.push(courant); courant = en.sous; dessiner(); return; } // sous-menu
    fermerRadial(); // ferme
    en.action?.(); // agit
  };
  // Dessine le camembert courant : un disque en parts égales, un disque central pour fermer.
  const NS = 'http://www.w3.org/2000/svg'; // espace de noms SVG
  const dessiner = (): void => {
    menu.replaceChildren(); // vide
    visee = null; // plus de visée
    const svg = document.createElementNS(NS, 'svg'); // dessin
    svg.setAttribute('class', 'tb-radial-svg');
    const e = RAYON_EXTERIEUR + 4; // marge pour les traits
    svg.setAttribute('viewBox', `${-e} ${-e} ${2 * e} ${2 * e}`);
    svg.style.cssText = `left:${-e}px;top:${-e}px;width:${2 * e}px;height:${2 * e}px`;
    const n = courant.length; // nombre de parts
    const places = positionsRadial(n, (RAYON_EXTERIEUR + RAYON_INTERIEUR) / 2); // centre de chaque part (libellés)
    boutons = courant.map((en, i) => {
      const part = document.createElementNS(NS, 'path'); // la part
      part.setAttribute('d', trace_part(i, n));
      part.setAttribute('fill-rule', 'evenodd');
      part.setAttribute('class', en.danger ? 'tb-part danger' : 'tb-part');
      part.setAttribute('role', 'menuitem'); // accessibilité
      part.setAttribute('aria-label', en.libelle); // nom lu
      part.setAttribute('tabindex', '0'); // au clavier
      part.addEventListener('click', () => { if (!ignore()) activer(en); }); // toucher une part
      part.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); activer(en); } }); // Entrée valide
      svg.append(part); // ajoute
      return part;
    });
    const centre = document.createElementNS(NS, 'circle'); // disque central
    centre.setAttribute('r', String(RAYON_INTERIEUR - 4));
    centre.setAttribute('class', 'tb-centre');
    centre.setAttribute('role', 'button');
    centre.setAttribute('aria-label', pile.length ? 'Retour' : 'Fermer le menu'); // nom lu
    centre.addEventListener('click', () => { if (ignore()) return; const avant = pile.pop(); if (avant) { courant = avant; dessiner(); } else fermerRadial(); }); // retour ou fermeture
    svg.append(centre);
    menu.append(svg); // dessin sous les libellés
    const croix = document.createElement('div'); // ✕ au centre
    croix.className = 'tb-radial-croix'; croix.textContent = pile.length ? '↩' : '✕'; // texte sûr
    menu.append(croix);
    courant.forEach((en, i) => {
      const lib = document.createElement('div'); // icône au-dessus du libellé
      lib.className = 'tb-radial-lib'; lib.style.left = `${places[i].x}px`; lib.style.top = `${places[i].y}px`;
      const signe = document.createElement('span'); signe.className = 'tb-radial-signe'; signe.textContent = en.signe; // texte sûr
      const mot = document.createElement('span'); mot.className = 'tb-radial-mot'; mot.textContent = en.libelle; // texte sûr
      lib.append(signe, mot); menu.append(lib);
    });
  };
  dessiner(); // première couronne

  const surLeMenu = (t: EventTarget | null): boolean => t instanceof Node && menu.contains(t); // le toucher est dans le menu
  const dehors = (e: PointerEvent): void => { if (!surLeMenu(e.target)) fermerRadial(); }; // toucher ailleurs : ferme
  const touche = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.stopPropagation(); fermerRadial(); } }; // Échap ferme
  const bouge = (e: PointerEvent): void => {
    if (e.pointerId !== pointeur) return; // pas le doigt qui a ouvert
    const m = menu.getBoundingClientRect(); // place du menu
    const v = indiceVise(e.clientX - (m.left + m.width / 2), e.clientY - (m.top + m.height / 2), courant.length); // bouton visé
    if (v !== null) aVise = true; // le doigt a visé une part
    if (v !== visee) { visee = v; boutons.forEach((b, i) => b.classList.toggle('vise', i === v)); } // surbrillance
  };
  const leve = (e: PointerEvent): void => {
    if (e.pointerId !== pointeur) return; // pas le doigt qui a ouvert
    pointeur = undefined; // il est levé : plus de visée
    ignorerJusqua = performance.now() + 400; // et on ignore le clic qui suit ce lever
    const v = visee; // bouton visé au moment de lever
    if (v !== null && courant[v]) activer(courant[v]); // glisser-lever choisit
    else if (aVise) fermerRadial(); // lever au centre après avoir visé : annule
  };
  menu.addEventListener('pointerdown', (e) => e.stopPropagation()); // les gestes de la table ne voient pas le menu
  document.addEventListener('pointerdown', dehors, true); // toucher ailleurs ferme
  document.addEventListener('keydown', touche, true); // Échap ferme
  window.addEventListener('pointermove', bouge); // visée
  window.addEventListener('pointerup', leve); // choix au lever
  window.addEventListener('pointercancel', leve); // geste interrompu
  nettoyage = () => {
    document.removeEventListener('pointerdown', dehors, true); // retire
    document.removeEventListener('keydown', touche, true); // retire
    window.removeEventListener('pointermove', bouge); // retire
    window.removeEventListener('pointerup', leve); // retire
    window.removeEventListener('pointercancel', leve); // retire
  };
}
