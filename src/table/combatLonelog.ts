// Add-ons Lonelog « combat » et « ressources » branchés sur la table : balises des acteurs posés, ouverture de combat, lignes de manche (Roster), instantané des ressources. Pur, sans DOM.

import { analyserTexte } from './lonelog'; // lecture des lignes
import { elementsDe, versBalise, type Suivi } from './suivi'; // état courant des balises

// Un acteur posé sur la table : un personnage (fiche ou jeton) ou un adversaire (photocopie).
export interface ActeurCombat {
  genre: 'pj' | 'adversaire'; // balise [PJ:] ou [F:]
  nom: string; // nom affiché (« Orque #2 »)
  endurance: number; // Endurance actuelle
  moral?: { nom: string; valeur: number }; // Haine, Détermination ou Espoir actuels
}

// La balise d'un acteur : [F:Orque #1|Endurance 7|Haine 2].
export function baliseActeur(a: ActeurCombat): string {
  const nom = a.nom.replace(/[\[\]|]/g, ' ').trim() || 'Sans nom'; // pas de caractère qui casserait la balise
  const champs = [`Endurance ${Math.max(0, Math.round(a.endurance))}`];
  if (a.moral) champs.push(`${a.moral.nom.replace(/[\[\]|]/g, ' ')} ${Math.max(0, Math.round(a.moral.valeur))}`);
  return `[${a.genre === 'pj' ? 'PJ' : 'F'}:${nom}|${champs.join('|')}]`;
}

// Les lignes qui ouvrent un combat : [COMBAT] puis l'état de départ de chaque acteur.
export function ouvertureCombat(acteurs: readonly ActeurCombat[]): string[] {
  return ['[COMBAT]', ...acteurs.map(baliseActeur)];
}

// La ligne de manche : « Rd3 Roster: [PJ:…] [F:…] ».
export function ligneManche(manche: number, acteurs: readonly ActeurCombat[]): string {
  return `Rd${manche}${acteurs.length > 0 ? ` Roster: ${acteurs.map(baliseActeur).join(' ')}` : ''}`;
}

// Où en est le combat d'après l'historique : ouvert ou non, et le numéro de la dernière manche.
export function etatCombat(textes: readonly string[]): { actif: boolean; manche: number } {
  let actif = false, manche = 0;
  for (const t of textes) for (const l of analyserTexte(t)) {
    if (l.type === 'bloc' && /^\[COMBAT\]$/i.test(l.corps)) { actif = true; manche = 0; }
    else if (l.type === 'bloc' && /^\[\/COMBAT\]$/i.test(l.corps)) actif = false;
    else if (l.type === 'scene') { actif = l.combat === true; manche = 0; } // une scène [COMBAT] ouvre le combat, toute autre le referme
    else if (l.type === 'tour' && l.tour !== undefined) manche = l.tour;
  }
  return { actif, manche };
}

// Chaque ligne d'une parole dite par un acteur autre que le personnage : « @ Frapper » devient « @(Orque #1) Frapper ».
export function adapterActeur(texte: string, nomActeur: string): string {
  const nom = nomActeur.replace(/[()\n]/g, ' ').trim();
  if (nom === '') return texte;
  return texte.split('\n').map((l) => (/^\s*@(?!\()/.test(l) ? l.replace(/^(\s*)@\s*/, `$1@(${nom}) `) : l)).join('\n');
}

// L'instantané des ressources : [RESOURCES] puis chaque objet et somme encore là, puis [/RESOURCES].
export function instantaneRessources(suivi: Suivi): string[] {
  const els = elementsDe(suivi, 'Inv', 'Wealth').filter((e) => !e.ferme);
  if (els.length === 0) return [];
  return ['[RESOURCES]', ...els.map((e) => versBalise(e).brut), '[/RESOURCES]'];
}
