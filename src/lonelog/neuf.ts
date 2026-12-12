// Création d'un carnet neuf : une première session, une première scène et une action vide, prêtes à écrire.
import { aujourdhui, metaVide, nouvelId, nouvelleLigne, type Carnet } from './model'; // modèle

// Un carnet neuf (la date de début de la fiche et celle de la session sont celles du jour).
export function carnetNeuf(maintenant: Date = new Date()): Carnet {
  const jour = aujourdhui(maintenant); // date du jour
  const session = nouvelleLigne('session', '', '1'); // première session
  session.date = jour; // datée du jour
  const meta = metaVide(); // fiche vide
  meta.debut = jour; // début de la campagne
  return {
    id: nouvelId(), // identifiant
    titre: '', // à donner
    meta, // fiche
    lignes: [session, nouvelleLigne('scene', '', 'S1'), nouvelleLigne('action')], // de quoi commencer
    creeLe: maintenant.getTime(), // création
    modifieLe: maintenant.getTime(), // dernière modification
  };
}
