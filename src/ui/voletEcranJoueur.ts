// Menu « Écran joueur » : le MJ coche les PJ autorisés dans la fenêtre joueur (leur jeton y est toujours visible, ils peuvent écrire au chat).
import { bibliotheque, surChangement } from '../state/pjAnneau'; // bibliothèque des PJ
import { persosDe } from '../table/jetons'; // personnages d'un jeton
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
export function initVoletEcranJoueur(f: FournituresVoletJoueur): () => void {
  const liste = byId('joueur-pj'); // zone de la liste
  const dessiner = (): void => {
    liste.replaceChildren(); // vide
    const surTable = new Set<string>([...f.etat.fiches.map((o) => o.persoId), ...f.etat.jetons.flatMap((j) => persosDe(j))]); // personnages présents sur la table (fiche ou jeton)
    const fiches = bibliotheque().fiches.filter((fi) => surTable.has(fi.id)); // seulement les PJ posés sur la table du MJ
    if (fiches.length === 0) liste.append(el('p', 'section-titre', "Aucun PJ sur la table : pose une fiche ou un jeton de PJ.")); // rien à cocher
    for (const fi of fiches) {
      const ligne = el('label', 'joueur-pj-ligne'); // une ligne par PJ
      const c = el('input', ''); c.type = 'checkbox'; c.checked = f.etat.joueur.pj.includes(fi.id); // case
      c.addEventListener('change', () => { f.etat.joueur = basculerPj(f.etat.joueur, fi.id); f.sauver(); f.surChangement(); dessiner(); }); // autorise ou retire
      ligne.append(c, el('span', '', fi.nom === '' ? 'Sans nom' : fi.nom)); liste.append(ligne); // nom en texte sûr
    }
  };
  const chatCase = byId<HTMLInputElement>('joueur-chat'); // « les joueurs voient le chat »
  chatCase.checked = f.etat.joueur.chat; // état actuel
  chatCase.addEventListener('change', () => { f.etat.joueur = { ...f.etat.joueur, chat: chatCase.checked }; f.sauver(); f.surChangement(); }); // le chat est montré ou caché aux joueurs
  surChangement(() => dessiner()); // la liste suit les PJ créés ou renommés
  dessiner(); // premier dessin
  return dessiner; // à rappeler quand la table change (fiche ou jeton posé ou retiré)
}
