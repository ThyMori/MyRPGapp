// Menu « Écran joueur » : le MJ coche les PJ autorisés dans la fenêtre joueur (leur jeton y est toujours visible, ils peuvent écrire au chat).
import { bibliotheque, surChangement } from '../state/pjAnneau'; // bibliothèque des PJ
import { basculerPj } from '../table/ecranJoueur'; // réglages (purs)
import type { EtatTable } from '../table/etat'; // état de la table
import { byId, el } from './dom'; // éléments

// Ce que la table fournit.
export interface FournituresVoletJoueur {
  etat: EtatTable; // état (les réglages y sont)
  sauver: () => void; // sauvegarde différée
  surChangement: () => void; // les PJ autorisés ont changé (jetons à renvoyer)
}

// Branche la liste des PJ autorisés.
export function initVoletEcranJoueur(f: FournituresVoletJoueur): void {
  const liste = byId('joueur-pj'); // zone de la liste
  const dessiner = (): void => {
    liste.replaceChildren(); // vide
    const fiches = bibliotheque().fiches; // tous les PJ
    if (fiches.length === 0) liste.append(el('p', 'section-titre', "Aucun PJ : crée-en dans le menu Personnages.")); // rien à cocher
    for (const fi of fiches) {
      const ligne = el('label', 'joueur-pj-ligne'); // une ligne par PJ
      const c = el('input', ''); c.type = 'checkbox'; c.checked = f.etat.joueur.pj.includes(fi.id); // case
      c.addEventListener('change', () => { f.etat.joueur = basculerPj(f.etat.joueur, fi.id); f.sauver(); f.surChangement(); dessiner(); }); // autorise ou retire
      ligne.append(c, el('span', '', fi.nom === '' ? 'Sans nom' : fi.nom)); liste.append(ligne); // nom en texte sûr
    }
  };
  surChangement(() => dessiner()); // la liste suit les PJ créés ou renommés
  dessiner(); // premier dessin
}
