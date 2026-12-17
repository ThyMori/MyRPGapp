// Balayages tactiles : le volet de gauche et le chat de droite s'ouvrent depuis le bord de l'écran et se replient en les balayant vers leur bord. Écoute seulement (rien n'est bloqué) : le déplacement et le zoom de la table, et les glissers de dés, continuent de fonctionner.
import { actionBalayage, departBord, sensBalayage } from '../table/gesteBord'; // règles pures
import { byId } from './dom'; // recherche d'élément

export interface FournituresGestes {
  voletOuvert: () => boolean; // le volet est-il ouvert ?
  regleVolet: (ouvert: boolean) => void; // ouvre ou ferme le volet
  chatOuvert: () => boolean; // le chat est-il ouvert ?
  regleChat: (ouvert: boolean) => void; // ouvre ou ferme le chat
}

const IGNORE = 'input, textarea, select, .barre-des, .boite-modif, .tb-radial, .fp-menu, dialog'; // départs qui gardent leur propre geste (dés, champs, menus)

export function initGestesPanneaux(f: FournituresGestes): void {
  const volet = byId('volet'), chat = byId('chat-fenetre');
  for (const b of document.querySelectorAll('.bord-balayage')) b.addEventListener('click', () => undefined); // un élément « cliquable » est préféré par le navigateur au toucher (sinon il vise le bouton voisin)
  let suivi: { id: number; x: number; y: number; t: number; bord: 'gauche' | 'droite' | null; volet: boolean; chat: boolean; dx: number; dy: number } | null = null;
  const fin = (): void => {
    const s = suivi; suivi = null; if (!s) return;
    const a = actionBalayage({ sens: sensBalayage(s.dx, s.dy, performance.now() - s.t), bord: s.bord, depuisVolet: s.volet, depuisChat: s.chat, voletOuvert: f.voletOuvert(), chatOuvert: f.chatOuvert() });
    if (a === 'volet-ouvrir') f.regleVolet(true); else if (a === 'volet-fermer') f.regleVolet(false);
    else if (a === 'chat-ouvrir') f.regleChat(true); else if (a === 'chat-fermer') f.regleChat(false);
  };
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || !e.isPrimary) { suivi = null; return; } // tactile, un seul doigt
    const cible = e.target instanceof Element ? e.target : null;
    const bande = cible?.closest<HTMLElement>('.bord-balayage'); // bande tout contre le bord : réservée au geste d'ouverture (la colonne de dés ne la voit pas)
    const bord = bande ? (bande.dataset.cote === 'droite' ? 'droite' : 'gauche') : departBord(e.clientX, window.innerWidth);
    if (!bande && cible?.closest(IGNORE)) { suivi = null; return; }
    suivi = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), bord, volet: !!cible && volet.contains(cible), chat: !!cible && chat.contains(cible), dx: 0, dy: 0 };
  }, true);
  document.addEventListener('pointermove', (e) => { if (suivi && e.pointerId === suivi.id) { suivi.dx = e.clientX - suivi.x; suivi.dy = e.clientY - suivi.y; } }, true);
  document.addEventListener('pointerup', (e) => { if (suivi && e.pointerId === suivi.id) { suivi.dx = e.clientX - suivi.x; suivi.dy = e.clientY - suivi.y; fin(); } }, true);
  document.addEventListener('pointercancel', (e) => { if (suivi && e.pointerId === suivi.id) fin(); }, true); // le navigateur a repris le geste : on juge sur ce qu'on a vu
}
