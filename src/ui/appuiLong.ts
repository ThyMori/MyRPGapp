// Appui long : un seul doigt (ou la souris), qui ne bouge presque pas, pendant DELAI_APPUI_LONG ms. Sert au menu radial des objets de la table.
import { DELAI_APPUI_LONG, aBouge } from '../table/radial'; // délai et tolérance de mouvement

// À appeler au « pointerdown » : surveille le geste et appelle `ouvrir` (position à l'écran, doigt) si c'est un appui long.
export function armerAppuiLong(e: PointerEvent, ouvrir: (x: number, y: number, pointerId: number) => void): void {
  const x0 = e.clientX; const y0 = e.clientY; // départ
  const id0 = e.pointerId; // doigt surveillé
  const arreter = (): void => {
    window.clearTimeout(minuteur); // plus d'attente
    window.removeEventListener('pointermove', bouge); window.removeEventListener('pointerup', fin, true); window.removeEventListener('pointercancel', fin, true); window.removeEventListener('pointerdown', autre, true); // plus d'écoute
  };
  const bouge = (ev: PointerEvent): void => { if (ev.pointerId === id0 && aBouge(ev.clientX - x0, ev.clientY - y0)) arreter(); }; // il a bougé : ce n'est pas un appui long
  const fin = (ev: PointerEvent): void => { if (ev.pointerId === id0) arreter(); }; // levé ou interrompu
  const autre = (ev: PointerEvent): void => { if (ev.pointerId !== id0) arreter(); }; // un deuxième doigt : c'est un pincement
  const minuteur = window.setTimeout(() => {
    arreter(); // une seule fois
    ouvrir(x0, y0, id0); // le menu s'ouvre autour du doigt
  }, DELAI_APPUI_LONG);
  window.addEventListener('pointermove', bouge); window.addEventListener('pointerup', fin, true); window.addEventListener('pointercancel', fin, true); window.addEventListener('pointerdown', autre, true); // écoute
}
