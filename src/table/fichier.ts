// Export et import d'une table dans un fichier JSON. Fonctions pures : le téléchargement est fait par l'écran.
import { nouvelId, type TableJeu } from './model'; // modèle
import { sanitizeTable } from './sanitize'; // remise en ordre

export const FORMAT = 'myrpgapp-table'; // marque du fichier
export const VERSION_FICHIER = 1; // numéro du format (à monter si la structure change de façon incompatible)
export const TAILLE_MAX_FICHIER = 5_000_000; // 5 Mo

// Le texte d'un fichier d'export pour une table.
export function exporterTable(table: TableJeu, maintenant: number): string {
  return JSON.stringify({ format: FORMAT, version: VERSION_FICHIER, exporteLe: maintenant, table }, null, 2); // JSON lisible
}

// Nom de fichier proposé (lettres, chiffres, tirets ; accents retirés).
export function nomDeFichier(table: TableJeu): string {
  const propre = table.nom.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); // nom sans accents ni signes
  return `table-${propre || 'sans-nom'}.json`; // nom final
}

// Résultat d'une lecture.
export type Lecture = { ok: true; table: TableJeu } | { ok: false; erreur: string };

// Lit un fichier d'export. La table reçoit un identifiant neuf (importer deux fois donne deux tables).
export function importerTable(contenu: string, maintenant: number, id: string = nouvelId()): Lecture {
  if (contenu.length > TAILLE_MAX_FICHIER) return { ok: false, erreur: 'Fichier trop gros (5 Mo au plus).' }; // trop gros
  let brut: unknown; // contenu lu
  try {
    brut = JSON.parse(contenu); // lecture
  } catch {
    return { ok: false, erreur: "Ce fichier n'est pas un fichier de table (JSON illisible)." }; // pas du JSON
  }
  const o = typeof brut === 'object' && brut !== null ? (brut as Record<string, unknown>) : {}; // enveloppe
  if (o.format !== FORMAT) return { ok: false, erreur: "Ce fichier n'est pas une table de MyRPGapp." }; // autre fichier
  if (typeof o.version !== 'number' || o.version > VERSION_FICHIER) return { ok: false, erreur: "Cette table vient d'une version plus récente de l'app : mets l'app à jour." }; // trop récent
  const table = sanitizeTable(o.table, maintenant); // remise en ordre
  if (!table) return { ok: false, erreur: 'La table est vide ou abîmée.' }; // illisible
  return { ok: true, table: { ...table, id, nom: table.nom || 'Table importée', modifieLe: maintenant } }; // table prête
}
