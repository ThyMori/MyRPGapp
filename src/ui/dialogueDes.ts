// Boîte « Quels dés lancer ? » : un nombre de dés par type (− / +), tout de suite lisible ; Lancer ou Annuler. Tout texte passe par textContent.
import { NOM_DE, TYPES_CHOIX, modifierChoix, nombreDeDes, typeLance, MAX_DES, type Choix, type ReglagesDes, type TypeChoix } from '../table/des'; // dés
import { el } from './dom'; // petit outil de création

// Ouvre la boîte. Rend le choix à lancer, ou null si on annule ou si aucun dé n'est choisi.
export function demanderDes(depart: Choix, reglages: ReglagesDes): Promise<Choix | null> {
  return new Promise((ok) => {
    const d = el('dialog', 'dialogue dialogue-des'); // la boîte
    d.append(el('h2', '', 'Quels dés lancer ?'));
    const corps = el('div', 'dialogue-corps des-lignes');
    const pied = el('div', 'dialogue-pied');
    d.append(corps, pied);
    let choix: Choix = { ...depart }; // choix en cours
    const lancer = el('button', 'btn btn-primary', 'Lancer'); lancer.type = 'button';
    const compteurs = new Map<TypeChoix, HTMLElement>(); // chiffre de chaque ligne
    const maj = (): void => {
      for (const t of TYPES_CHOIX) { const c = compteurs.get(t); if (c) { c.textContent = String(choix[t] ?? 0); c.parentElement?.classList.toggle('actif', (choix[t] ?? 0) > 0); } }
      const n = nombreDeDes(choix);
      lancer.textContent = n > 0 ? `Lancer (${n})` : 'Lancer'; lancer.disabled = n === 0;
    };
    for (const t of TYPES_CHOIX) {
      const ligne = el('div', 'des-ligne'); // une ligne par type
      const nom = typeLance(t, reglages); // d6 ↔ d6 runes, d12 ↔ d12 Anneau
      const lib = el('span', 'des-nom', NOM_DE[nom] + (t === 'd100' ? ' (2 × D10)' : ''));
      const moins = el('button', 'icon-btn', '−'); moins.type = 'button'; moins.setAttribute('aria-label', `Un ${NOM_DE[nom]} de moins`);
      const plus = el('button', 'icon-btn', '+'); plus.type = 'button'; plus.setAttribute('aria-label', `Un ${NOM_DE[nom]} de plus`);
      const n = el('span', 'des-compte', '0'); n.setAttribute('aria-live', 'polite'); compteurs.set(t, n);
      moins.addEventListener('click', () => { choix = modifierChoix(choix, t, -1); maj(); });
      plus.addEventListener('click', () => { choix = modifierChoix(choix, t, 1); maj(); });
      lib.addEventListener('click', () => { choix = modifierChoix(choix, t, 1); maj(); }); // toucher le nom = un de plus (rapide)
      ligne.append(lib, moins, n, plus); corps.append(ligne);
    }
    const note = el('p', 'des-note', `${MAX_DES} dés au plus. Toucher un nom ajoute un dé.`);
    corps.append(note);
    const efface = el('button', 'btn', 'Tout à zéro'); efface.type = 'button'; efface.addEventListener('click', () => { choix = {}; maj(); });
    const annule = el('button', 'btn', 'Annuler'); annule.type = 'button'; annule.addEventListener('click', () => d.close());
    let reponse: Choix | null = null;
    lancer.addEventListener('click', () => { if (nombreDeDes(choix) > 0) { reponse = choix; d.close(); } });
    d.addEventListener('keydown', (e) => { if (e.key === 'Enter' && nombreDeDes(choix) > 0) { e.preventDefault(); reponse = choix; d.close(); } }); // Entrée lance
    pied.append(efface, annule, lancer);
    d.addEventListener('close', () => { d.remove(); ok(reponse); });
    document.body.append(d);
    maj(); d.showModal(); lancer.focus();
  });
}
