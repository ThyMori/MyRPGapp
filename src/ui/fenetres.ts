// Fenêtres flottantes de la table (façon Fantasy Grounds) : une fiche, un carnet ou un oracle s'ouvre dans une fenêtre qu'on déplace,
// qu'on redimensionne et qu'on ferme, sans quitter la table. L'écran existant est simplement déplacé dans la fenêtre, puis remis à sa place.
import { borner, pleinEcran, rectDepart, redimensionner, BARRE, type Rect } from '../table/fenetres'; // géométrie pure
import type { ScreenId } from '../state/settings'; // écrans
import { byId } from './dom'; // éléments
import { declarerFlottant, declencherEcran, retirerFlottant } from './nav'; // navigation

interface Ouverte { ecran: ScreenId; fenetre: HTMLElement; section: HTMLElement; repere: Comment; rect: Rect } // une fenêtre ouverte
const ouvertes = new Map<ScreenId, Ouverte>(); // par écran
let zIndex = 10; // la dernière fenêtre touchée passe devant

// Taille de la zone des fenêtres.
function zone(): { w: number; h: number } {
  const r = (byId('tb-fenetres').parentElement ?? byId('tb-fenetres')).getBoundingClientRect(); // zone = la place des écrans (la couche vide est masquée)
  return { w: r.width, h: r.height };
}

// Pose la fenêtre à son emplacement (plein écran sur téléphone).
function placer(o: Ouverte): void {
  const z = zone(); // zone
  const f = o.fenetre; // fenêtre
  f.classList.toggle('tb-fenetre-pleine', pleinEcran(z)); // téléphone : toute la zone
  if (pleinEcran(z)) { f.style.cssText = ''; return; } // CSS s'en occupe
  o.rect = borner(o.rect, z); // dans la zone
  f.style.left = `${o.rect.x}px`; f.style.top = `${o.rect.y}px`; f.style.width = `${o.rect.w}px`; f.style.height = `${o.rect.h}px`; // emplacement
}

// Ferme la fenêtre d'un écran : l'écran retrouve sa place dans la page, caché.
export function fermerFenetre(ecran: ScreenId): void {
  const o = ouvertes.get(ecran); // la fenêtre
  if (!o) return;
  ouvertes.delete(ecran); // oubliée d'abord (la navigation ne la rappelle pas)
  retirerFlottant(ecran); // l'écran n'est plus flottant
  o.repere.replaceWith(o.section); // l'écran revient à sa place
  o.section.hidden = true; // caché : la navigation décide ensuite
  o.fenetre.remove(); // la fenêtre disparaît
}

// Ouvre l'écran dans une fenêtre flottante (ou ramène la fenêtre déjà ouverte devant).
export function ouvrirFenetre(ecran: ScreenId, titre: string): void {
  const deja = ouvertes.get(ecran); // déjà ouverte ?
  if (deja) { deja.fenetre.style.zIndex = String(++zIndex); declencherEcran(ecran); return; } // devant, et mise à jour
  const section = document.getElementById(`screen-${ecran}`); // l'écran
  if (!section) return;
  const f = document.createElement('div'); f.className = 'tb-fenetre'; f.style.zIndex = String(++zIndex); // fenêtre
  f.setAttribute('role', 'dialog'); f.setAttribute('aria-label', titre); // accessibilité
  const barre = document.createElement('div'); barre.className = 'tb-fenetre-barre'; // barre de titre
  const nom = document.createElement('span'); nom.className = 'tb-fenetre-titre'; nom.textContent = titre; // titre (textContent)
  const x = document.createElement('button'); x.type = 'button'; x.className = 'tb-fenetre-x'; x.textContent = '×'; x.setAttribute('aria-label', `Fermer « ${titre} »`); // fermer
  barre.append(nom, x);
  const corps = document.createElement('div'); corps.className = 'tb-fenetre-corps'; // contenu
  const coin = document.createElement('div'); coin.className = 'tb-fenetre-coin'; // poignée de taille
  f.append(barre, corps, coin);
  const repere = document.createComment(`fenêtre ${ecran}`); // repère pour remettre l'écran
  section.replaceWith(repere); // l'écran quitte la page...
  corps.append(section); // ...et entre dans la fenêtre
  section.hidden = false; // visible
  const o: Ouverte = { ecran, fenetre: f, section, repere, rect: rectDepart(ouvertes.size, zone()) }; // état
  ouvertes.set(ecran, o);
  declarerFlottant(ecran, () => fermerFenetre(ecran)); // la navigation sait la fermer
  byId('tb-fenetres').append(f); // dans la zone
  placer(o);
  x.addEventListener('click', () => fermerFenetre(ecran)); // ×
  f.addEventListener('pointerdown', () => { f.style.zIndex = String(++zIndex); }, true); // devant au toucher
  glisser(barre, o, (dx, dy) => { o.rect = { ...o.rect, x: o.rect.x + dx, y: o.rect.y + dy }; placer(o); }); // déplacer
  glisser(coin, o, (dx, dy) => { o.rect = redimensionner(o.rect, dx, dy, zone()); placer(o); }); // redimensionner
  declencherEcran(ecran); // l'écran se dessine
}

// Branche un glisser (souris, doigt ou stylet) : appelle agir avec le déplacement depuis le dernier point.
function glisser(poignee: HTMLElement, o: Ouverte, agir: (dx: number, dy: number) => void): void {
  poignee.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('button')) return; // le bouton garde son clic
    if (e.pointerType === 'mouse' && e.button !== 0) return; // clic gauche
    if (o.fenetre.classList.contains('tb-fenetre-pleine')) return; // plein écran : rien à bouger
    e.preventDefault(); e.stopPropagation(); // pas de sélection, la table ne bouge pas
    poignee.setPointerCapture(e.pointerId); // suit partout
    let px = e.clientX; let py = e.clientY; // dernier point
    const suivre = (m: PointerEvent): void => { agir(m.clientX - px, m.clientY - py); px = m.clientX; py = m.clientY; }; // déplacement relatif
    const fini = (): void => { poignee.removeEventListener('pointermove', suivre); poignee.removeEventListener('pointerup', fini); poignee.removeEventListener('pointercancel', fini); }; // fin
    poignee.addEventListener('pointermove', suivre); poignee.addEventListener('pointerup', fini); poignee.addEventListener('pointercancel', fini);
  });
}

// Taille de la barre de titre exportée pour les styles (tests visuels).
export const HAUTEUR_BARRE = BARRE;
