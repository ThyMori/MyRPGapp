// Pont entre la fiche (qui montre les compétences) et la table (qui lance les dés dans le chat). La fiche ne connaît pas la table.
import type { FicheAnneau } from '../pj/anneau'; // fiche

type Gestionnaire = (fiche: FicheAnneau, competence: string) => void;
let gestionnaire: Gestionnaire | null = null; // posé par la table

// La table s'inscrit : elle sait lancer les dés d'une compétence.
export function surLancerCompetence(g: Gestionnaire): void {
  gestionnaire = g;
}

// La fiche demande un jet (rend faux si la table n'est pas là pour le lancer).
export function lancerCompetence(fiche: FicheAnneau, competence: string): boolean {
  if (!gestionnaire) return false;
  gestionnaire(fiche, competence);
  return true;
}
