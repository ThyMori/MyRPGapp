// Menu radial : des boutons en couronne autour d'un point (appui long sur un objet de la table, ou clic droit).
// On peut le choisir de deux façons : garder le doigt posé, glisser vers un bouton et lever ; ou lever puis toucher un bouton.
// La géométrie (places, bouton visé) est dans src/table/radial.ts (pure, testée) ; ici il n'y a que le dessin et les événements.
import { RAYON_RADIAL, TAILLE_BOUTON_RADIAL, centreRadial, indiceVise, positionsRadial } from '../table/radial'; // géométrie

// Un bouton du menu : un libellé court, un signe, et soit une action, soit un sous-menu.
export interface EntreeRadial {
  libelle: string; // mot court affiché sous le signe
  signe: string; // petit signe (un caractère)
  action?: () => void; // ce que fait le bouton
  sous?: EntreeRadial[]; // sous-menu (remplace la couronne ; le centre ramène en arrière)
  danger?: boolean; // action destructive : bouton rouge
  teinte?: string; // nom de couleur (data-couleur) pour les boutons de choix de couleur
  couleurNote?: boolean; // la teinte est celle d'une note (sinon celle d'un pin)
  encre?: boolean; // la teinte est celle d'une encre
  pion?: boolean; // la teinte est celle d'un pion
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
  let visee: number | null = null; // bouton visé par le doigt posé
  let boutons: HTMLButtonElement[] = []; // boutons dessinés
  const pile: EntreeRadial[][] = []; // menus précédents
  let ignorerJusqua = pointeur !== undefined ? Infinity : 0; // le doigt qui ouvre le menu est encore posé (puis 400 ms après : le clic que le navigateur tactile envoie au lever tombe sur le centre du menu et le fermerait)
  const ignore = (): boolean => performance.now() < ignorerJusqua; // les clics sont-ils à ignorer ?

  // Active une entrée : sous-menu ou action (le menu se ferme avant l'action).
  const activer = (en: EntreeRadial): void => {
    if (en.sous) { pile.push(courant); courant = en.sous; dessiner(); return; } // sous-menu
    fermerRadial(); // ferme
    en.action?.(); // agit
  };
  // Dessine la couronne courante.
  const dessiner = (): void => {
    menu.replaceChildren(); // vide
    visee = null; // plus de visée
    const places = positionsRadial(courant.length, RAYON_RADIAL); // places
    boutons = courant.map((en, i) => {
      const b = document.createElement('button'); // bouton
      b.type = 'button'; // pas un bouton de formulaire
      b.className = 'tb-radial-bouton'; // classe
      b.setAttribute('role', 'menuitem'); // accessibilité
      b.setAttribute('aria-label', en.libelle); // nom lu
      b.style.left = `${places[i].x - TAILLE_BOUTON_RADIAL / 2}px`; // place
      b.style.top = `${places[i].y - TAILLE_BOUTON_RADIAL / 2}px`; // place
      if (en.danger) b.classList.add('danger'); // rouge
      if (en.teinte) { b.dataset.teinte = en.teinte; b.dataset.genre = en.encre ? 'encre' : en.pion ? 'pion' : en.couleurNote ? 'note' : 'pin'; } // pastille de couleur
      const signe = document.createElement('span'); // signe
      signe.className = 'tb-radial-signe'; // classe
      signe.textContent = en.teinte ? '' : en.signe; // texte sûr
      const mot = document.createElement('span'); // libellé
      mot.className = 'tb-radial-mot'; // classe
      mot.textContent = en.libelle; // texte sûr
      b.append(signe, mot); // contenu
      b.addEventListener('click', () => { if (!ignore()) activer(en); }); // toucher un bouton
      menu.append(b); // ajoute
      return b;
    });
    const centre = document.createElement('button'); // bouton du centre : fermer ou revenir
    centre.type = 'button'; // pas un bouton de formulaire
    centre.className = 'tb-radial-centre'; // classe
    centre.textContent = pile.length ? '↩' : '✕'; // signe
    centre.setAttribute('aria-label', pile.length ? 'Retour' : 'Fermer le menu'); // nom lu
    centre.addEventListener('click', () => { if (ignore()) return; const avant = pile.pop(); if (avant) { courant = avant; dessiner(); } else fermerRadial(); }); // retour ou fermeture
    menu.append(centre); // ajoute
  };
  dessiner(); // première couronne

  const surLeMenu = (t: EventTarget | null): boolean => t instanceof Node && menu.contains(t); // le toucher est dans le menu
  const dehors = (e: PointerEvent): void => { if (!surLeMenu(e.target)) fermerRadial(); }; // toucher ailleurs : ferme
  const touche = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.stopPropagation(); fermerRadial(); } }; // Échap ferme
  const bouge = (e: PointerEvent): void => {
    if (e.pointerId !== pointeur) return; // pas le doigt qui a ouvert
    const m = menu.getBoundingClientRect(); // place du menu
    const v = indiceVise(e.clientX - (m.left + m.width / 2), e.clientY - (m.top + m.height / 2), courant.length); // bouton visé
    if (v !== visee) { visee = v; boutons.forEach((b, i) => b.classList.toggle('vise', i === v)); } // surbrillance
  };
  const leve = (e: PointerEvent): void => {
    if (e.pointerId !== pointeur) return; // pas le doigt qui a ouvert
    pointeur = undefined; // il est levé : plus de visée
    ignorerJusqua = performance.now() + 400; // et on ignore le clic qui suit ce lever
    const v = visee; // bouton visé au moment de lever
    if (v !== null && courant[v]) activer(courant[v]); // glisser-lever choisit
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
