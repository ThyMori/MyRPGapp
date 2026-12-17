// Total de tous les jets posés sur la table (fenêtre du bas). Pur, testé : la table affiche le détail et le total de CHAQUE jet, puis leur somme.
import { resumer, texteModif } from './des'; // résumé d'un jet
import type { ObjetJet } from './jets'; // jets

export interface LigneJet { id: string; texte: string; total: number }
export interface TotalTable { jets: LigneJet[]; total: number }

// Une ligne par jet (dans l'ordre de pose) et la somme de leurs totaux. `exclus` : jets à ne pas compter (qui roulent encore, ou qu'on efface).
export function resumerTable(jets: readonly ObjetJet[], exclus: ReadonlySet<string> = new Set()): TotalTable {
  const lignes: LigneJet[] = [];
  for (const j of jets) {
    if (exclus.has(j.id)) continue;
    const r = resumer(j.des, j.modif, j.mode);
    const groupes = r.lignes.filter((l) => !l.startsWith('Avantage') && !l.startsWith('Désavantage') && !l.startsWith('Modificateur'));
    const entete = j.mode === 'adv' ? 'Avantage · ' : j.mode === 'dis' ? 'Désavantage · ' : '';
    const modif = j.modif !== 0 ? ` · modificateur ${texteModif(j.modif)}` : '';
    lignes.push({ id: j.id, texte: `${entete}${groupes.join(' · ')}${modif}`, total: r.total });
  }
  return { jets: lignes, total: lignes.reduce((n, l) => n + l.total, 0) };
}
