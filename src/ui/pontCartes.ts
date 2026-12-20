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
// Ce qu'on emporte en glissant la ligne d'un voyage (sa fiche sera posée sur la table).
export interface VoyageGlisse {
  voyage: { voyageId: string }; // le voyage
  nom: string; // son nom (affiché sous le doigt)
}
// Ce qu'on emporte en glissant le médaillon d'un personnage (un jeton sera posé sur la table).
export interface JetonGlisse {
  jeton: { persoId: string }; // le personnage
  nom: string; // son nom (affiché sous le doigt)
}
export interface AdversaireGlisse { adversaire: { advId: string }; nom: string } // un PNJ du menu : il sera photocopié et posé sur la table
export interface OracleGlisse { oracle: { oracleId: string }; nom: string } // un oracle du menu : sa feuille sera posée sur la table
export type Glissee = CarteGlissee | FicheGlissee | VoyageGlisse | JetonGlisse | AdversaireGlisse | OracleGlisse; // une carte, une fiche ou un jeton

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

// Ouverture d'une carte du volet depuis la table (menu radial › Éditer) : la vue en grand est la même que depuis le menu de gauche.
let ouvreurCarte: ((carteId: string) => Promise<boolean>) | null = null; // posé par la section Cartes
export function brancherOuvreurCarte(f: (carteId: string) => Promise<boolean>): void { ouvreurCarte = f; } // la section dit comment ouvrir une carte
export async function ouvrirCarteDuVolet(carteId: string): Promise<boolean> { return ouvreurCarte ? ouvreurCarte(carteId) : false; } // faux si la carte n'existe plus

// Rangement dans les dossiers du volet : on glisse une ligne (carte, dossier, personnage) sur un dossier, ou sur « racine ».
export interface Rangement {
  zone: string; // la section (« cartes », « pj »)
  kind: string; // genre de l'élément glissé (« carte », « dossier », « perso »)
  id: string; // son identifiant
  nom: string; // son nom (affiché sous le doigt)
}
type Rangeur = (r: Rangement, cible: string | null) => void; // cible = dossier (null = racine)
const rangeurs = new Map<string, Rangeur>(); // une fonction de rangement par section
export function brancherRangeur(zone: string, f: Rangeur): void { rangeurs.set(zone, f); } // la section dit ce qu'elle fait d'un rangement

// Le cadre « cible de dépôt » sous le doigt (un dossier ou la racine d'une section), s'il y en a un.
function cibleSous(x: number, y: number): HTMLElement | null {
  for (const e of document.elementsFromPoint(x, y)) { const c = e.closest<HTMLElement>('[data-zone]'); if (c) return c; } // le premier cadre de dépôt sous le doigt
  return null;
}

// Rend une ligne « glissable » vers la table (si `carte` rend quelque chose) et/ou vers un dossier du volet (si `ranger` est donné).
// Souris : glisser. Doigt : glisser horizontal (pose sur la table, le volet se ferme sur téléphone) ou appui long puis glisser (rangement, le volet reste ouvert).
export function armerGlisser(el: HTMLElement, carte: () => Glissee | null, miniature: () => string | undefined, ranger?: () => Rangement): () => boolean {
  let glisse = false; // un glisser vient d'avoir lieu
  el.style.touchAction = 'pan-y'; // le doigt vertical défile, l'horizontal nous revient
  el.style.setProperty('-webkit-touch-callout', 'none'); // pas de menu système à l'appui long
  el.addEventListener('contextmenu', (e) => e.preventDefault()); // l'appui long ne doit pas ouvrir un menu
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return; // clic principal seulement
    glisse = false; // nouveau geste
    const x0 = e.clientX; const y0 = e.clientY; // départ
    const etroit = window.matchMedia('(max-width: 699px)').matches; // téléphone : le volet cache la table
    let mode: 'table' | 'ranger' = 'table'; // ce que fait ce glisser
    let fant: HTMLElement | null = null; // l'image qui suit le doigt
    let croix: HTMLElement | null = null; // zone « annuler » en bas de l'écran
    let surbrillance: HTMLElement | null = null; // dossier visé
    let appui: number | undefined; // minuteur de l'appui long
    const bloquerDefilement = (ev: TouchEvent): void => { ev.preventDefault(); }; // le doigt ne fait plus défiler le volet pendant le glisser
    const surCroix = (ev: PointerEvent): boolean => croix !== null && dansRectangle(ev.clientX, ev.clientY, croix.getBoundingClientRect(), 16); // doigt sur la croix ?
    const cibleOk = (c: HTMLElement | null): boolean => c !== null && ranger !== undefined && c.dataset.zone === ranger().zone; // un dossier de la même section
    const arreterAppui = (): void => { window.clearTimeout(appui); appui = undefined; }; // plus d'attente
    const fin = (ev: PointerEvent, deposer: boolean): void => {
      arreterAppui(); // plus d'appui long
      window.removeEventListener('pointermove', bouger); window.removeEventListener('pointerup', lever); window.removeEventListener('pointercancel', annuler); // plus d'écoute
      window.removeEventListener('touchmove', bloquerDefilement); // le défilement revient
      if (fant) { fant.removeEventListener('pointermove', bougerFantome); fant.removeEventListener('pointerup', leverFantome); fant.removeEventListener('pointercancel', annulerFantome); fant.remove(); } // retire le fantôme
      const annule = surCroix(ev); // lâché sur la croix : rien n'est posé
      croix?.remove(); croix = null; // retire la croix
      surbrillance?.classList.remove('cible-depot'); surbrillance = null; // plus de dossier allumé
      if (fant && deposer && !annule) {
        const cible = cibleSous(ev.clientX, ev.clientY); // dossier sous le doigt ?
        if (ranger && cibleOk(cible)) { const r = ranger(); rangeurs.get(r.zone)?.(r, cible?.dataset.dossier ? cible.dataset.dossier : null); } // rangé dans le dossier (ou à la racine)
        else {
          const r = byId('table').getBoundingClientRect(); // la table
          const surVolet = document.elementsFromPoint(ev.clientX, ev.clientY).some((x) => x.id === 'volet'); // lâché sur le volet : pas sur la table
          const dedans = !surVolet && ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom; // lâché sur la table ?
          const c = carte(); // ce qu'on pose
          if (dedans && c && !(etroit && mode === 'ranger')) for (const d of depots) d(c, ev.clientX, ev.clientY); // pose la carte, la fiche ou le jeton
        }
      }
      document.body.classList.remove('glisse-carte'); // curseur normal
      fant = null; // fini
    };
    const placer = (cx: number, cy: number): void => {
      if (!fant) return;
      fant.style.left = `${cx}px`; fant.style.top = `${cy}px`; // suit le doigt
      const c = cibleSous(cx, cy); const bon = cibleOk(c) ? c : null; // dossier visé
      if (bon !== surbrillance) { surbrillance?.classList.remove('cible-depot'); bon?.classList.add('cible-depot'); surbrillance = bon; } // le dossier visé s'allume
    };
    const bougerFantome = (ev: PointerEvent): void => { placer(ev.clientX, ev.clientY); croix?.classList.toggle('active', surCroix(ev)); }; // le fantôme reçoit les mouvements une fois le glisser lancé
    const leverFantome = (ev: PointerEvent): void => fin(ev, true); // lâché
    const annulerFantome = (ev: PointerEvent): void => fin(ev, false); // interrompu
    // Lance le glisser (fantôme, croix, capture du doigt).
    const lancer = (m: 'table' | 'ranger', cx: number, cy: number): void => {
      mode = m; glisse = true; // on glisse
      arreterAppui(); // une seule fois
      fant = document.createElement('div'); // fantôme
      fant.className = 'carte-fantome'; // style
      const mini = m === 'table' ? miniature() : undefined; // petite image
      if (mini) fant.style.backgroundImage = `url(${mini})`; // aperçu
      else { fant.textContent = ranger ? ranger().nom : (carte()?.nom ?? ''); fant.classList.add('avec-nom'); } // pas d'image : le nom
      document.body.append(fant); // visible
      croix = document.createElement('div'); // croix d'annulation
      croix.className = 'zone-annuler'; // style
      croix.textContent = '✕'; // signe
      croix.setAttribute('aria-label', 'Lâcher ici pour annuler'); // nom lu
      document.body.append(croix); // visible
      document.body.classList.add('glisse-carte'); // curseur
      window.addEventListener('touchmove', bloquerDefilement, { passive: false }); // pas de défilement du volet pendant le glisser
      fant.setPointerCapture(e.pointerId); // le fantôme reçoit la suite du geste (même si la ligne disparaît)
      fant.addEventListener('pointermove', bougerFantome); fant.addEventListener('pointerup', leverFantome); fant.addEventListener('pointercancel', annulerFantome); // écoute
      placer(cx, cy); // première position
      if (etroit && m === 'table') byId('btn-volet-fermer').click(); // téléphone : le volet cache la table, on le ferme (pas pour ranger)
    };
    const bouger = (ev: PointerEvent): void => {
      if (ev.pointerId !== e.pointerId || fant) return; // autre doigt ou déjà lancé
      const dx = ev.clientX - x0; const dy = ev.clientY - y0; // déplacement
      const tactile = ev.pointerType === 'touch' || ev.pointerType === 'pen'; // doigt ou stylet
      if (tactile && Math.hypot(dx, dy) > 8) arreterAppui(); // le doigt bouge : ce n'est plus un appui long
      const lance = tactile ? Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2 : Math.hypot(dx, dy) > 6; // seuil
      if (!lance) return; // pas encore
      if (!carte() && !ranger) return; // rien à emporter
      lancer(carte() ? 'table' : 'ranger', ev.clientX, ev.clientY); // doigt : vers la table ; souris : les deux possibles, décidé au lâcher
    };
    const lever = (ev: PointerEvent): void => { if (ev.pointerId === e.pointerId) fin(ev, false); }; // levé sans avoir glissé : c'est un clic
    const annuler = (ev: PointerEvent): void => { if (ev.pointerId === e.pointerId) fin(ev, false); }; // interrompu (défilement)
    window.addEventListener('pointermove', bouger); window.addEventListener('pointerup', lever); window.addEventListener('pointercancel', annuler); // écoute le début (sur la fenêtre : le doigt ou la souris peut quitter l'élément avant le seuil)
    if (ranger && (e.pointerType === 'touch' || e.pointerType === 'pen')) appui = window.setTimeout(() => lancer('ranger', x0, y0), 450); // appui long au doigt : rangement dans les dossiers
  });
  el.addEventListener('dragstart', (e) => e.preventDefault()); // pas de glisser natif
  return () => glisse; // a-t-on glissé ?
}
