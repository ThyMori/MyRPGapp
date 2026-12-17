// Bibliothèque des voyages, partagée entre le volet (liste, fiche en grand) et la table (fiches Voyage posées).
// Une seule donnée en mémoire : chaque vue la lit ici et prévient les autres quand elle la change.
import { loadJson, saveJson } from './storage'; // stockage local
import { nettoyerVoyages, remplacerVoyage, type BibliothequeVoyage, type FicheVoyage } from '../pj/voyage'; // voyages

const CLE = 'pj.voyage'; // clé de stockage (myrpgapp.pj.voyage)
let bib: BibliothequeVoyage = nettoyerVoyages(loadJson(CLE)); // voyages sauvegardés, nettoyés
type Ecouteur = (source: string) => void; // « source » = qui a changé (pour ne pas se redessiner soi-même)
const ecouteurs = new Set<Ecouteur>(); // vues à prévenir

// La bibliothèque actuelle.
export function bibliothequeVoyages(): BibliothequeVoyage { return bib; }

// Un voyage par son identifiant.
export function voyageDe(id: string): FicheVoyage | undefined { return bib.fiches.find((x) => x.id === id); }

// Remplace toute la bibliothèque, l'enregistre et prévient. Rend vrai si l'écriture a réussi.
export function remplacerVoyages(n: BibliothequeVoyage, source: string): boolean {
  bib = n; // en mémoire
  const ok = saveJson(CLE, bib); // sur l'appareil
  for (const e of [...ecouteurs]) e(source); // prévient les vues
  return ok;
}

// Enregistre un voyage modifié.
export function enregistrerVoyage(m: FicheVoyage, source: string): boolean { return remplacerVoyages(remplacerVoyage(bib, m), source); }

// S'inscrit aux changements ; rend la fonction qui se désinscrit.
export function surChangementVoyages(e: Ecouteur): () => void { ecouteurs.add(e); return () => { ecouteurs.delete(e); }; }
