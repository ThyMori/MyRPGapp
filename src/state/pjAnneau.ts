// Bibliothèque des personnages de L'Anneau Unique, partagée entre le volet (liste, fiche en grand) et la table (fiches posées).
// Une seule donnée en mémoire : chaque vue la lit ici et prévient les autres quand elle la change.
import { loadJson, saveJson } from './storage'; // stockage local
import { teinte as teinteRepli } from '../table/jetons'; // teinte de repli
import { nettoyerPj, remplacerFiche, type BibliothequePj, type FicheAnneau } from '../pj/anneau'; // fiches

const CLE = 'pj.anneau'; // clé de stockage (myrpgapp.pj.anneau)
const brut = loadJson(CLE); // stockage brut
let bib: BibliothequePj = nettoyerPj(brut); // fiches sauvegardées, nettoyées
if (bib.fiches.some((f) => !((brut as { fiches?: { id?: string; teinte?: unknown }[] } | null)?.fiches ?? []).some((x) => x.id === f.id && typeof x.teinte === 'number'))) saveJson(CLE, bib); // anciens personnages : leur couleur attribuée est gardée tout de suite
type Ecouteur = (source: string) => void; // « source » = qui a changé (pour ne pas se redessiner soi-même)
const ecouteurs = new Set<Ecouteur>(); // vues à prévenir

// La bibliothèque actuelle.
export function bibliotheque(): BibliothequePj {
  return bib; // lecture
}

// La teinte (0 à 359) d'un personnage : la sienne, sinon une teinte de repli tirée de son identifiant.
export function teinteDePerso(id: string): number {
  const t = ficheDe(id)?.teinte; // couleur choisie
  return typeof t === 'number' ? t : teinteRepli(id);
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
