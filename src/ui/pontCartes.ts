// Pont entre le menu Cartes (volet) et la table : glisser une carte vers la table, et prévenir la table quand une carte change.
// Pas de logique de jeu ici : seulement le geste de glisser (doigt ou souris) et de petits messages.
import { byId } from './dom'; // recherche d'élément
import { dansRectangle } from '../table/zone'; // point dans un rectangle
import type { GrilleCarte } from '../table/grilleCarte'; // grille d'hexagones

// Ce qu'on emporte en glissant une carte.
export interface CarteGlissee {
  carteId: string; // la carte du menu
  imageId: string; // son image
  nom: string; // son nom
  w: number; // largeur de l'image (pixels)
  h: number; // hauteur de l'image (pixels)
  grille?: GrilleCarte; // sa grille d'hexagones, si elle est réglée
}

// Ce qu'on emporte en glissant la ligne d'un personnage (sa fiche sera posée sur la table).
export interface FicheGlissee {
  fiche: { jeu: 'anneau'; persoId: string }; // le personnage
  nom: string; // son nom (affiché sous le doigt)
}
// Ce qu'on emporte en glissant le médaillon d'un personnage (un jeton sera posé sur la table).
export interface JetonGlisse {
  jeton: { persoId: string }; // le personnage
  nom: string; // son nom (affiché sous le doigt)
}
export type Glissee = CarteGlissee | FicheGlissee | JetonGlisse; // une carte, une fiche ou un jeton

type Depot = (c: Glissee, clientX: number, clientY: number) => void; // appelée quand on lâche sur la table (chaque module ignore ce qui n'est pas pour lui)
const depots: Depot[] = []; // les modules de la table s'inscrivent ici

// La table dit ce qu'elle fait d'une carte lâchée sur elle.
export function brancherDepot(f: Depot): void {
  depots.push(f); // retenu
}

// Messages de la bibliothèque vers la table.
const messages = new EventTarget(); // petit canal interne

// La grille d'une carte a changé (réglée dans la vue en grand).
export function signalerGrille(carteId: string, grille: GrilleCarte): void {
  messages.dispatchEvent(new CustomEvent('grille', { detail: { carteId, grille } })); // prévient
}
// Des images ont été effacées de la banque (carte ou dossier supprimé).
export function signalerImagesEffacees(images: string[]): void {
  messages.dispatchEvent(new CustomEvent('images', { detail: { images } })); // prévient
}
// La table écoute ces deux messages.
export function ecouter(grille: (carteId: string, g: GrilleCarte) => void, images: (ids: string[]) => void): void {
  messages.addEventListener('grille', (e) => { const d = (e as CustomEvent<{ carteId: string; grille: GrilleCarte }>).detail; grille(d.carteId, d.grille); }); // grille
  messages.addEventListener('images', (e) => images((e as CustomEvent<{ images: string[] }>).detail.images)); // images
}

// Rend un élément (la ligne d'une carte du menu) « glissable » vers la table.
// Souris : on glisse après 6 px. Doigt : on glisse sur un mouvement plutôt horizontal (le mouvement vertical fait défiler le volet).
// Rend une fonction « vient-on de glisser ? » pour ignorer le clic qui suit.
export function armerGlisser(el: HTMLElement, carte: () => Glissee, miniature: () => string | undefined): () => boolean {
  let glisse = false; // un glisser vient d'avoir lieu
  el.style.touchAction = 'pan-y'; // le doigt vertical défile, l'horizontal nous revient
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return; // clic principal seulement
    glisse = false; // nouveau geste
    const x0 = e.clientX; const y0 = e.clientY; // départ
    let fant: HTMLElement | null = null; // l'image qui suit le doigt
    let croix: HTMLElement | null = null; // zone « annuler » en bas de l'écran
    const surCroix = (ev: PointerEvent): boolean => croix !== null && dansRectangle(ev.clientX, ev.clientY, croix.getBoundingClientRect(), 16); // doigt sur la croix ?
    const fin = (ev: PointerEvent, deposer: boolean): void => {
      window.removeEventListener('pointermove', bouger); window.removeEventListener('pointerup', lever); window.removeEventListener('pointercancel', annuler); // plus d'écoute
      if (fant) { fant.removeEventListener('pointermove', bougerFantome); fant.removeEventListener('pointerup', leverFantome); fant.removeEventListener('pointercancel', annulerFantome); fant.remove(); } // retire le fantôme
      const annule = surCroix(ev); // lâché sur la croix : rien n'est posé
      croix?.remove(); croix = null; // retire la croix
      if (fant && deposer && !annule) {
        const r = byId('table').getBoundingClientRect(); // la table
        const dedans = ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom; // lâché sur la table ?
        if (dedans) { const c = carte(); for (const d of depots) d(c, ev.clientX, ev.clientY); } // pose la carte ou la fiche
      }
      document.body.classList.remove('glisse-carte'); // curseur normal
      fant = null; // fini
    };
    const placer = (ev: PointerEvent): void => { if (fant) { fant.style.left = `${ev.clientX}px`; fant.style.top = `${ev.clientY}px`; croix?.classList.toggle('active', surCroix(ev)); } }; // suit le doigt, la croix s'allume dessous
    const bougerFantome = (ev: PointerEvent): void => placer(ev); // le fantôme reçoit les mouvements une fois le glisser lancé
    const leverFantome = (ev: PointerEvent): void => fin(ev, true); // lâché
    const annulerFantome = (ev: PointerEvent): void => fin(ev, false); // interrompu
    const bouger = (ev: PointerEvent): void => {
      if (ev.pointerId !== e.pointerId || fant) return; // autre doigt ou déjà lancé
      const dx = ev.clientX - x0; const dy = ev.clientY - y0; // déplacement
      const tactile = ev.pointerType === 'touch' || ev.pointerType === 'pen'; // doigt ou stylet
      const lance = tactile ? Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2 : Math.hypot(dx, dy) > 6; // seuil
      if (!lance) return; // pas encore
      glisse = true; // on glisse
      fant = document.createElement('div'); // fantôme
      fant.className = 'carte-fantome'; // style
      const m = miniature(); // petite image
      if (m) fant.style.backgroundImage = `url(${m})`; // aperçu
      else { fant.textContent = carte().nom; fant.classList.add('avec-nom'); } // pas d'image : le nom
      document.body.append(fant); // visible
      croix = document.createElement('div'); // croix d'annulation
      croix.className = 'zone-annuler'; // style
      croix.textContent = '✕'; // signe
      croix.setAttribute('aria-label', 'Lâcher ici pour annuler'); // nom lu
      document.body.append(croix); // visible
      document.body.classList.add('glisse-carte'); // curseur
      fant.setPointerCapture(e.pointerId); // le fantôme reçoit la suite du geste (même si la ligne disparaît)
      fant.addEventListener('pointermove', bougerFantome); fant.addEventListener('pointerup', leverFantome); fant.addEventListener('pointercancel', annulerFantome); // écoute
      placer(ev); // première position
      if (window.matchMedia('(max-width: 699px)').matches) byId('btn-volet-fermer').click(); // téléphone : le volet cache la table, on le ferme
    };
    const lever = (ev: PointerEvent): void => { if (ev.pointerId === e.pointerId) fin(ev, false); }; // levé sans avoir glissé : c'est un clic
    const annuler = (ev: PointerEvent): void => { if (ev.pointerId === e.pointerId) fin(ev, false); }; // interrompu (défilement)
    window.addEventListener('pointermove', bouger); window.addEventListener('pointerup', lever); window.addEventListener('pointercancel', annuler); // écoute le début (sur la fenêtre : le doigt ou la souris peut quitter l'élément avant le seuil)
  });
  el.addEventListener('dragstart', (e) => e.preventDefault()); // pas de glisser natif
  return () => glisse; // a-t-on glissé ?
}
