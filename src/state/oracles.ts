// Oracles personnels (menu Oracles du volet) : liste enregistrée sur l'appareil, commune à toutes les tables.
import { loadJson, saveJson } from './storage'; // stockage local
import { nettoyerOracles, type Oracle } from '../table/oracles'; // oracles (pur)

const CLE = 'oracles.perso'; // clé de stockage (myrpgapp.oracles.perso)
let perso: Oracle[] = nettoyerOracles(loadJson(CLE)); // oracles sauvegardés, nettoyés
type Ecouteur = () => void; const ecouteurs = new Set<Ecouteur>(); // vues à prévenir

export const oraclesPerso = (): Oracle[] => perso; // les oracles personnels actuels

// Remplace la liste, l'enregistre et prévient. Rend vrai si l'écriture a réussi.
export function remplacerOraclesPerso(n: Oracle[]): boolean {
  perso = n; const ok = saveJson(CLE, perso); for (const e of [...ecouteurs]) e(); return ok;
}
export function surChangementOracles(e: Ecouteur): () => void { ecouteurs.add(e); return () => { ecouteurs.delete(e); }; } // s'inscrit
