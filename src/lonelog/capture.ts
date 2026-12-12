// Texte Lonelog d'un jet fait depuis une fiche de personnage (BRP ou L'Anneau Unique), pour le proposer au carnet.
import type { Outcome } from '../rules/tor'; // résultat d'un jet de L'Anneau Unique

// Jet BRP : « Persuasion d100=34 vs 55 -> réussite ».
export function jetBrp(nom: string, de: number, cible: number, issue: string): string {
  return `${nom.trim() || 'Jet'} d100=${de} vs ${cible} -> ${issue}`; // compétence, dé, seuil, issue
}

// Jet de L'Anneau Unique : « Épée Destin=8 Maîtrise=4,2 = 14 vs SR 14 -> Réussite ».
export function jetTor(nom: string, o: Outcome, niveau: string): string {
  const destin = o.keptFace === 'eye' ? 'Œil' : o.keptFace === 'gandalf' ? 'Gandalf' : String(o.keptFace); // face du dé du Destin retenue
  const maitrise = o.successDice.filter((d) => !d.ignored).map((d) => String(d.face)).join(','); // dés de Maîtrise comptés
  return `${nom.trim() || 'Jet'} Destin=${destin}${maitrise ? ` Maîtrise=${maitrise}` : ''} = ${o.total} vs SR ${o.targetNumber} -> ${niveau}`; // total, seuil, niveau
}

// Une ligne à proposer au carnet.
export interface CaptureLigne {
  type: 'question' | 'jet' | 'resultat' | 'table' | 'consequence'; // type Lonelog
  texte: string; // contenu (peut être vide : à compléter dans le carnet)
}

// Un jet de fiche : la ligne « d: », puis une conséquence à écrire.
export function captureJet(texte: string): CaptureLigne[] {
  return [{ type: 'jet', texte }, { type: 'consequence', texte: '' }]; // jet puis conséquence
}

// Un Oui/Non : la question (peut être vide), le résultat avec son dé, puis une conséquence à écrire.
export function captureOuiNon(question: string, reponse: string, de: number, probabilite: string): CaptureLigne[] {
  return [{ type: 'question', texte: question.trim() }, { type: 'resultat', texte: `${reponse} (d100=${de}, ${probabilite.toLowerCase()})` }, { type: 'consequence', texte: '' }]; // question, résultat, conséquence
}

// Un tirage dans une table : « Action d100=42 -> Chasser », puis une conséquence à écrire.
export function captureTable(nom: string, taille: number, de: number, entree: string): CaptureLigne[] {
  return [{ type: 'table', texte: `${nom} d${taille}=${de} -> ${entree}` }, { type: 'consequence', texte: '' }]; // tirage puis conséquence
}
