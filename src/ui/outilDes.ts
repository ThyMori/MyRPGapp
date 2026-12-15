// Outil « dés » de la barre de la table : on saisit les deux dés, on les glisse sur la table, on les lâche : la fenêtre « Quels dés lancer ? » s'ouvre.
// Un simple toucher ouvre aussi la fenêtre.
import { byId } from './dom'; // éléments
import { ouvrirLanceur } from './lanceurDes'; // fenêtre du lanceur

// Branche le glisser-déposer de l'outil.
export function initOutilDes(): void {
  const outil = byId('tb-outil-des'); // les deux dés de la barre
  outil.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return; // clic gauche seulement
    e.preventDefault(); // pas de sélection
    e.stopPropagation(); // la table ne bouge pas
    outil.setPointerCapture(e.pointerId); // suit le doigt partout
    const decalage = e.pointerType === 'mouse' ? 0 : -40; // au doigt, les dés sont un peu au-dessus pour rester visibles
    const fantome = document.createElement('div'); // dés qui suivent le doigt
    fantome.className = 'des-fantome'; // style
    fantome.append(document.createElement('span'), document.createElement('span')); // deux petits dés
    document.body.append(fantome); // au-dessus de tout
    const suivre = (ev: PointerEvent): void => { fantome.style.left = `${ev.clientX}px`; fantome.style.top = `${ev.clientY + decalage}px`; }; // suit
    suivre(e); // première place
    const fini = (ev: PointerEvent): void => {
      if (ev.pointerId !== e.pointerId) return; // pas notre doigt
      outil.removeEventListener('pointermove', suivre); // retire
      outil.removeEventListener('pointerup', fini);
      outil.removeEventListener('pointercancel', fini);
      fantome.remove(); // le fantôme disparaît
      if (ev.type === 'pointerup') ouvrirLanceur(); // lâché (ou touché) : on demande quels dés
    };
    outil.addEventListener('pointermove', suivre); // suit
    outil.addEventListener('pointerup', fini); // lâché
    outil.addEventListener('pointercancel', fini); // interrompu
  });
  outil.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ouvrirLanceur(); } }); // au clavier
}
