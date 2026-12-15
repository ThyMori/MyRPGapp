// Tables de jeu gardées sur l'appareil, par storage.ts.
import { sanitizeTables } from '../table/sanitize'; // remise en ordre
import type { TableJeu } from '../table/model'; // table
import { loadJson, saveJson } from './storage'; // mémoire locale

// Lit les tables (liste vide si rien n'est enregistré ou si c'est abîmé).
export function loadTables(): TableJeu[] {
  return sanitizeTables(loadJson('table.tables')); // tables valides
}

// Enregistre les tables. Rend false si le stockage est bloqué ou plein.
export function saveTables(liste: TableJeu[]): boolean {
  return saveJson('table.tables', liste); // écrit
}

// Identifiant de la table ouverte la dernière fois (undefined si inconnu).
export function loadCourante(): string | undefined {
  const v = loadJson('table.courante'); // valeur lue
  return typeof v === 'string' ? v : undefined; // texte ou rien
}

// Mémorise la table ouverte.
export function saveCourante(id: string): boolean {
  return saveJson('table.courante', id); // écrit
}
