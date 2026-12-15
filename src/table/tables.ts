// Opérations sur la liste des tables : créer, renommer, dupliquer, supprimer. Fonctions pures.
import { MAX_NOM, MAX_TABLES, nouvelId, tableNeuve, type TableJeu } from './model'; // modèle

// Un nom qui n'est pas déjà pris (« Table », « Table 2 », « Table 3 »…).
export function nomLibre(tables: TableJeu[], base: string): string {
  const pris = new Set(tables.map((t) => t.nom.trim().toLowerCase())); // noms pris
  const b = base.trim().slice(0, MAX_NOM - 5) || 'Table'; // base non vide, avec de la place pour le numéro
  if (!pris.has(b.toLowerCase())) return b; // libre tel quel
  for (let n = 2; ; n++) {
    const essai = `${b} ${n}`; // essai suivant
    if (!pris.has(essai.toLowerCase())) return essai; // premier libre
  }
}

// Ajoute une table neuve à la fin (null si la limite est atteinte).
export function ajouterTable(tables: TableJeu[], nom: string, maintenant: number, id: string = nouvelId()): { tables: TableJeu[]; table: TableJeu } | null {
  if (tables.length >= MAX_TABLES) return null; // trop de tables
  const table = tableNeuve(nomLibre(tables, nom || 'Table'), maintenant, id); // table vide
  return { tables: [...tables, table], table }; // liste agrandie
}

// Renomme (le nom vide est refusé : la table garde son nom).
export function renommerTable(tables: TableJeu[], id: string, nom: string, maintenant: number): TableJeu[] {
  const propre = nom.trim().slice(0, MAX_NOM); // nom nettoyé
  if (!propre) return tables; // refusé
  return tables.map((t) => (t.id === id ? { ...t, nom: propre, modifieLe: maintenant } : t)); // nom changé
}

// Copie d'une table (objets compris) sous un nom libre (null si la limite est atteinte ou si la table n'existe pas).
export function dupliquerTable(tables: TableJeu[], id: string, maintenant: number, nouveau: string = nouvelId()): { tables: TableJeu[]; table: TableJeu } | null {
  const src = tables.find((t) => t.id === id); // original
  if (!src || tables.length >= MAX_TABLES) return null; // impossible
  const table: TableJeu = { ...structuredClone(src), id: nouveau, nom: nomLibre(tables, `${src.nom} (copie)`), creeLe: maintenant, modifieLe: maintenant }; // copie profonde
  return { tables: [...tables, table], table }; // liste agrandie
}

// Supprime une table. On ne laisse jamais la liste vide : la dernière supprimée est remplacée par une table neuve.
export function supprimerTable(tables: TableJeu[], id: string, maintenant: number): TableJeu[] {
  const reste = tables.filter((t) => t.id !== id); // sans elle
  return reste.length ? reste : [tableNeuve('Table', maintenant)]; // au moins une
}
