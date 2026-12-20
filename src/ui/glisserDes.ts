// Le petit glyphe de dés d'une feuille d'oracle : un clic le lance (avec la boîte de question), le glisser dans la fenêtre du chat lance l'oracle tout seul.
import { dansRectangle } from '../table/zone'; // point dans un rectangle

// Arme un élément : `clic` si on le touche, `surChat` si on le lâche sur le chat (fenêtre ou bouton).
export function armerGlypheDes(glyphe: HTMLElement, clic: () => void, surChat: () => void): void {
  glyphe.style.touchAction = 'none'; // le doigt ne fait ni défiler ni déplacer la table
  glyphe.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return; // clic principal seulement
    e.stopPropagation(); // la table ne bouge pas et l'appui long ne s'arme pas
    const x0 = e.clientX; const y0 = e.clientY; // départ
    let fant: HTMLElement | null = null; // le dé qui suit le doigt
    const sousChat = (x: number, y: number): boolean => ['chat-fenetre', 'chat-bouton'].some((id) => { const c = document.getElementById(id); return c !== null && !c.hidden && dansRectangle(x, y, c.getBoundingClientRect(), 0); }); // sur le chat ?
    const bouger = (ev: PointerEvent): void => {
      if (ev.pointerId !== e.pointerId) return;
      if (!fant && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 6) { // le glisser commence
        fant = document.createElement('div'); fant.className = 'carte-fantome avec-nom'; fant.textContent = '🎲'; document.body.append(fant); // fantôme
        document.body.classList.add('glisse-carte'); // curseur
      }
      if (fant) { fant.style.left = `${ev.clientX}px`; fant.style.top = `${ev.clientY}px`; fant.classList.toggle('cible-depot', sousChat(ev.clientX, ev.clientY)); } // suit le doigt, s'allume sur le chat
    };
    const fin = (ev: PointerEvent, valide: boolean): void => {
      if (ev.pointerId !== e.pointerId) return;
      window.removeEventListener('pointermove', bouger); window.removeEventListener('pointerup', lever); window.removeEventListener('pointercancel', annuler); // plus d'écoute
      const glisse = fant !== null; fant?.remove(); fant = null; document.body.classList.remove('glisse-carte'); // nettoyage
      if (!valide) return; // interrompu
      if (!glisse) clic(); // simple clic
      else if (sousChat(ev.clientX, ev.clientY)) surChat(); // lâché sur le chat
    };
    const lever = (ev: PointerEvent): void => fin(ev, true); const annuler = (ev: PointerEvent): void => fin(ev, false);
    window.addEventListener('pointermove', bouger); window.addEventListener('pointerup', lever); window.addEventListener('pointercancel', annuler);
  });
}
