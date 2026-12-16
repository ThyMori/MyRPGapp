// Bibliothèque des personnages de L'Anneau Unique, partagée entre le volet (liste, fiche en grand) et la table (fiches posées).
// Une seule donnée en mémoire : chaque vue la lit ici et prévient les autres quand elle la change.
import { loadJson, saveJson } from './storage'; // stockage local
import { nettoyerPj, remplacerFiche, type BibliothequePj, type FicheAnneau } from '../pj/anneau'; // fiches

const CLE = 'pj.anneau'; // clé de stockage (myrpgapp.pj.anneau)
let bib: BibliothequePj = nettoyerPj(loadJson(CLE)); // fiches sauvegardées, nettoyées
type Ecouteur = (source: string) => void; // « source » = qui a changé (pour ne pas se redessiner soi-même)
const ecouteurs = new Set<Ecouteur>(); // vues à prévenir

// La bibliothèque actuelle.
export function bibliotheque(): BibliothequePj {
  return bib; // lecture
}

// Une fiche par son identifiant.
export function ficheDe(id: string): FicheAnneau | undefined {
  return bib.fiches.find((x) => x.id === id); // trouvée ou non
}

// Remplace toute la bibliothèque (ajout, suppression, renommage…), l'enregistre et prévient. Rend vrai si l'écriture a réussi.
export function remplacerBibliotheque(n: BibliothequePj, source: string): boolean {
  bib = n; // en mémoire
  const ok = saveJson(CLE, bib); // sur l'appareil
  for (const e of [...ecouteurs]) e(source); // prévient les vues
  return ok;
}

// Enregistre une fiche modifiée.
export function enregistrerFiche(m: FicheAnneau, source: string): boolean {
  return remplacerBibliotheque(remplacerFiche(bib, m), source); // remplacée puis écrite
}

// S'inscrit aux changements ; rend la fonction qui se désinscrit.
export function surChangement(e: Ecouteur): () => void {
  ecouteurs.add(e); // inscrit
  return () => { ecouteurs.delete(e); }; // se désinscrit
}
