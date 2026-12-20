// Qui peut écrire « @ » pour qui dans le chat. Pur, sans DOM.
// Règle : le MJ peut écrire « @(Nom) … » pour tout personnage ; le résultat est le même que si ce personnage écrivait « @ … ». Un personnage ne peut agir que pour lui.
import type { Locuteur } from './chat'; // un locuteur

const norme = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); // sans accents ni majuscules

// Le personnage désigné par un nom écrit (nom entier, ou avant la première virgule : « Torwald »). Null s'il y en a zéro ou plusieurs.
export function trouverPerso(nom: string, persos: readonly Locuteur[]): Locuteur | null {
  const n = norme(nom); if (n === '') return null;
  const exacts = persos.filter((p) => norme(p.nom) === n); if (exacts.length === 1) return exacts[0];
  if (exacts.length > 1) return null;
  const courts = persos.filter((p) => norme(p.nom.split(',')[0]) === n); // « Torwald, fils de Leiknir » → « Torwald »
  return courts.length === 1 ? courts[0] : null;
}

// Un morceau de parole : à qui il revient (null = le locuteur d'origine) et son texte.
export interface Morceau { qui: Locuteur | null; texte: string }

// Parole du MJ : les lignes « @(Perso) … » deviennent la parole du personnage (« @ … ») ; le reste reste au MJ. Les lignes voisines du même auteur sont regroupées.
export function redistribuerMJ(texte: string, persos: readonly Locuteur[]): Morceau[] {
  const res: Morceau[] = [];
  for (const ligne of texte.split('\n')) {
    const m = /^\s*@\(([^)]*)\)\s*(.*)$/.exec(ligne); const p = m ? trouverPerso(m[1], persos) : null;
    const qui = p; const t = p && m ? `@ ${m[2]}`.trimEnd() : ligne;
    const dernier = res[res.length - 1];
    if (dernier && dernier.qui?.persoId === qui?.persoId && (dernier.qui === null) === (qui === null)) dernier.texte += `\n${t}`; else res.push({ qui, texte: t });
  }
  return res.filter((x) => x.texte.trim() !== '');
}

// Parole d'un personnage : une ligne « @(Autre) … » pour un autre est refusée (message d'erreur) ; « @(Soi) … » devient « @ … ».
export function restreindreActeur(texte: string, soi: Locuteur, persos: readonly Locuteur[]): { texte: string } | { erreur: string } {
  const lignes: string[] = [];
  for (const ligne of texte.split('\n')) {
    const m = /^\s*@\(([^)]*)\)\s*(.*)$/.exec(ligne);
    if (!m) { lignes.push(ligne); continue; }
    const p = trouverPerso(m[1], persos);
    if (p && p.persoId === soi.persoId) lignes.push(`@ ${m[2]}`.trimEnd());
    else return { erreur: 'Seul le MJ peut faire agir un autre acteur : écris simplement « @ » pour toi.' };
  }
  return { texte: lignes.join('\n') };
}
