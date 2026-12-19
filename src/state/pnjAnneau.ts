// Bibliothèque des adversaires et PNJ de L'Anneau Unique (menu Personnages › PNJ), partagée entre le volet et les fiches en grand.
import { loadJson, saveJson } from './storage'; // stockage local
import { ajouterCatalogue } from '../pj/catalogueAdversaires'; // adversaires du livre
import { nettoyerAdvs, remplacerAdv, type BibliothequeAdv, type FicheAdversaire } from '../pj/adversaire'; // fiches

const CLE = 'pnj.anneau'; // clé de stockage (myrpgapp.pnj.anneau)
let bib: BibliothequeAdv = nettoyerAdvs(loadJson(CLE)); // fiches sauvegardées, nettoyées
// Premier lancement : les adversaires du livre sont ajoutés une fois (drapeau « pnj.catalogue »). Supprimés ensuite, ils ne reviennent pas tout seuls ; le bouton du menu les remet.
if (loadJson('pnj.catalogue') !== 1) { bib = ajouterCatalogue(bib, Date.now()); saveJson(CLE, bib); saveJson('pnj.catalogue', 1); }
type Ecouteur = (source: string) => void; const ecouteurs = new Set<Ecouteur>(); // vues à prévenir

export const bibliothequePnj = (): BibliothequeAdv => bib; // la bibliothèque actuelle
export const adversaireDe = (id: string): FicheAdversaire | undefined => bib.fiches.find((x) => x.id === id); // une fiche

// Remplace toute la bibliothèque, l'enregistre et prévient. Rend vrai si l'écriture a réussi.
export function remplacerBibliothequePnj(n: BibliothequeAdv, source: string): boolean {
  bib = n; const ok = saveJson(CLE, bib); for (const e of [...ecouteurs]) e(source); return ok;
}
export const enregistrerAdversaire = (m: FicheAdversaire, source: string): boolean => remplacerBibliothequePnj(remplacerAdv(bib, m), source); // une fiche modifiée
export function surChangementPnj(e: Ecouteur): () => void { ecouteurs.add(e); return () => { ecouteurs.delete(e); }; } // s'inscrit
