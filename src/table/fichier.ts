// Export et import d'une table dans un fichier JSON. Fonctions pures : le téléchargement est fait par l'écran.
import { nouvelId, type TableJeu } from './model'; // modèle
import { estImageSure, imagesDe } from './images'; // images des cartes
import { sanitizeTable } from './sanitize'; // remise en ordre

export const FORMAT = 'myrpgapp-table'; // marque du fichier
export const VERSION_FICHIER = 3; // numéro du format (1 = sans images, 2 = images des cartes dans `images`, 3 = encre des blocs d'écriture et des cartes ; à monter si la structure change de façon incompatible)
export const TAILLE_MAX_FICHIER = 80_000_000; // 80 Mo (les images des cartes sont dans le fichier)

// Le texte d'un fichier d'export pour une table. `images` = les images gardées à part (identifiant → data URL) ; seules celles que la table utilise sont écrites.
export function exporterTable(table: TableJeu, maintenant: number, images: Record<string, string> = {}): string {
  const dedans: Record<string, string> = {}; // images utilisées
  for (const id of imagesDe(table.objets)) if (typeof images[id] === 'string') dedans[id] = images[id]; // celles qu'on a
  return JSON.stringify({ format: FORMAT, version: VERSION_FICHIER, exporteLe: maintenant, table, images: dedans }); // JSON compact (les images sont lourdes)
}

// Nom de fichier proposé (lettres, chiffres, tirets ; accents retirés).
export function nomDeFichier(table: TableJeu): string {
  const propre = table.nom.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); // nom sans accents ni signes
  return `table-${propre || 'sans-nom'}.json`; // nom final
}

// Résultat d'une lecture.
// `images` = les images à ranger dans la banque, sous leurs identifiants NEUFS (déjà reportés dans les cartes de la table).
export type Lecture = { ok: true; table: TableJeu; images: Record<string, string> } | { ok: false; erreur: string };

// Lit un fichier d'export. La table reçoit un identifiant neuf (importer deux fois donne deux tables).
export function importerTable(contenu: string, maintenant: number, id: string = nouvelId(), nouvelleImage: () => string = nouvelId): Lecture {
  if (contenu.length > TAILLE_MAX_FICHIER) return { ok: false, erreur: 'Fichier trop gros (80 Mo au plus).' }; // trop gros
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
  // Images : chacune reçoit un identifiant neuf (importer deux fois ne mélange rien) ; une image abîmée ou absente laisse sa carte sans image.
  const brutes = typeof o.images === 'object' && o.images !== null && !Array.isArray(o.images) ? (o.images as Record<string, unknown>) : {}; // images du fichier
  const renomme = new Map<string, string>(); // ancien identifiant → neuf
  const images: Record<string, string> = {}; // images à ranger
  for (const obj of table.objets) {
    if (obj.type !== 'carte' || !obj.imageId) continue; // pas une carte avec image
    let neuf = renomme.get(obj.imageId); // déjà vue ?
    if (neuf === undefined) {
      const donnee = Object.prototype.hasOwnProperty.call(brutes, obj.imageId) ? brutes[obj.imageId] : undefined; // l'image du fichier
      neuf = estImageSure(donnee) ? nouvelleImage() : ''; // utilisable ou non
      if (neuf) images[neuf] = donnee as string; // à ranger
      renomme.set(obj.imageId, neuf); // retenu
    }
    obj.imageId = neuf; // la carte pointe sur l'identifiant neuf
  }
  return { ok: true, table: { ...table, id, nom: table.nom || 'Table importée', modifieLe: maintenant }, images }; // table prête
}
