// Pages du classeur (carnets Lonelog, oracles) posées sur la table : version « carte » consultable. Logique pure (sans DOM ni stockage).
import { typeDef, type Carnet } from '../lonelog/model'; // carnet et types de ligne
import { tailleDe, type Oracle } from '../oracles/oracles'; // oracle
import { COORD_MAX, MAX_LIGNES_PIECE, MAX_LIGNE_PIECE, MAX_NOM_PIN, nouvelId, type ObjetTable, type PieceTable, type SourcePiece } from './model'; // modèle
import { zMax } from './objets'; // empilement

export const PIECE_W = 420; // largeur d'une page neuve
export const PIECE_H = 400; // hauteur d'une page neuve

// Ce que la boîte propose : une entrée par carnet ou oracle.
export interface EntreePiece {
  source: SourcePiece; // carnet ou oracle
  refId: string; // identifiant de l'original
  nom: string; // titre
  sous: string; // petite ligne sous le nom
  lignes: string[]; // extrait posé sur la table
}

// Borne un texte.
const court = (t: string, n: number): string => t.trim().replace(/\s+/g, ' ').slice(0, n);

// Extrait d'un carnet : ses dernières lignes (là où se passe l'histoire), avec leur notation Lonelog.
export function entreeCarnet(c: Carnet): EntreePiece {
  const textes = c.lignes
    .map((l) => { const d = typeDef(l.type); return court(`${l.etiq ? `${l.etiq} ` : ''}${d.avant}${l.texte}${d.apres}`, MAX_LIGNE_PIECE); }) // une ligne notée
    .filter((t) => t !== ''); // sans les lignes vides
  return { source: 'carnet', refId: c.id, nom: court(c.titre || 'Sans titre', MAX_NOM_PIN), sous: `${c.lignes.length} ligne${c.lignes.length > 1 ? 's' : ''}`, lignes: textes.slice(-MAX_LIGNES_PIECE) }; // les dernières
}

// Extrait d'un oracle : à quoi il sert, puis quelques entrées.
export function entreeOracle(o: Oracle): EntreePiece {
  const lignes = [o.description, ...o.entrees.slice(0, MAX_LIGNES_PIECE - 1).map((e, i) => `${i + 1}. ${e}`)].map((t) => court(t, MAX_LIGNE_PIECE)).filter(Boolean); // description puis entrées
  return { source: 'oracle', refId: o.id, nom: court(o.nom, MAX_NOM_PIN), sous: `d${tailleDe(o)}${o.perso ? ' · à moi' : ''}`, lignes: lignes.slice(0, MAX_LIGNES_PIECE) }; // extrait
}

// Une page neuve centrée sur (cx, cy), posée au-dessus de tout.
export function creerPiece(objets: ObjetTable[], cx: number, cy: number, e: EntreePiece, id: string = nouvelId()): PieceTable {
  const borne = (n: number): number => Math.round(Math.min(COORD_MAX, Math.max(-COORD_MAX, n))); // reste dans le canevas
  return { id, type: 'piece', x: borne(cx - PIECE_W / 2), y: borne(cy - PIECE_H / 2), w: PIECE_W, h: PIECE_H, z: zMax(objets) + 1, source: e.source, refId: e.refId, nom: e.nom, lignes: e.lignes }; // page prête
}

// La page déjà posée pour cet original (undefined si aucune).
export function pieceDeja(objets: ObjetTable[], source: SourcePiece, refId: string): PieceTable | undefined {
  return objets.find((o): o is PieceTable => o.type === 'piece' && o.source === source && o.refId === refId); // la première
}

// Remet à jour titre et extrait des pages posées. Rend la MÊME liste si rien n'a changé.
export function actualiserPieces(objets: ObjetTable[], entrees: EntreePiece[]): ObjetTable[] {
  let change = false; // quelque chose a bougé
  const res = objets.map((o) => {
    if (o.type !== 'piece') return o; // pas une page
    const e = entrees.find((x) => x.source === o.source && x.refId === o.refId); // son original
    if (!e) return o; // original supprimé : on garde le dernier extrait
    if (e.nom === o.nom && e.lignes.length === o.lignes.length && e.lignes.every((l, i) => l === o.lignes[i])) return o; // identique
    change = true; // à remplacer
    return { ...o, nom: e.nom, lignes: e.lignes }; // extrait à jour
  });
  return change ? res : objets; // même liste si rien
}
