// Les personnages (PJ) posés sur la table : la table dit comment les lister, les fiches de voyage les proposent.
import { ficheDe } from './pjAnneau'; // bibliothèque des PJ

let fournisseur: () => string[] = () => []; // identifiants des PJ posés (vide tant que la table n'est pas là)

// La table indique où lire les fiches posées.
export function definirPjSurTable(f: () => string[]): void {
  fournisseur = f; // mémorise
}

// Noms des PJ présents sur la table : sans doublon, sans nom vide, dans l'ordre de pose.
export function nomsPjSurTable(): string[] {
  const vus = new Set<string>(); const noms: string[] = []; // déjà listés
  for (const id of fournisseur()) {
    const nom = (ficheDe(id)?.nom ?? '').trim(); // nom du perso
    if (nom === '' || vus.has(nom.toLowerCase())) continue; // vide ou déjà là
    vus.add(nom.toLowerCase()); noms.push(nom); // ajoute
  }
  return noms;
}
