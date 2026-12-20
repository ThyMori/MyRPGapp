// Accès sûr au stockage local du navigateur (il peut être bloqué : mode privé, quota plein…).
// Toutes les clés commencent par « myrpgapp. » pour ne pas se mélanger avec d'autres sites.
// Les données d'une table (voir src/table/tables.ts) vivent dans l'espace de la table ouverte ; la table d'origine garde les clés historiques.
import { PRINCIPALE, cleStockage, nettoyerRegistre } from '../table/tables'; // clés par table (pur)
const PREFIX = 'myrpgapp.';
const CLE_REGISTRE = 'tables'; // le registre des tables (un réglage de l'appareil, hors espace de table)

// La table ouverte, lue UNE fois au chargement : changer de table = recharger la page.
function lireActive(): string {
  try {
    const brut = localStorage.getItem(PREFIX + CLE_REGISTRE); // registre stocké
    return brut === null ? PRINCIPALE : nettoyerRegistre(JSON.parse(brut), 0).active; // table ouverte (repli : d'origine)
  } catch {
    return PRINCIPALE; // stockage bloqué ou abîmé
  }
}
export const tableActive: string = lireActive(); // identifiant de la table ouverte

// Lit la valeur JSON d'une clé pour une table donnée.
export function loadJsonDe(table: string, key: string): unknown {
  try {
    const brut = localStorage.getItem(PREFIX + cleStockage(table, key)); // texte stocké
    return brut === null ? undefined : JSON.parse(brut); // transforme en valeur
  } catch {
    return undefined; // stockage bloqué ou JSON abîmé : on repart de zéro
  }
}

// Écrit la valeur JSON d'une clé pour une table donnée. Rend false si l'écriture a échoué.
export function saveJsonDe(table: string, key: string, value: unknown): boolean {
  try {
    localStorage.setItem(PREFIX + cleStockage(table, key), JSON.stringify(value)); // écrit le texte
    return true; // réussi
  } catch {
    return false; // quota plein ou stockage bloqué
  }
}

// Efface une clé pour une table donnée.
export function removeJsonDe(table: string, key: string): void {
  try { localStorage.removeItem(PREFIX + cleStockage(table, key)); } catch { /* stockage bloqué : rien à faire */ } // sans erreur
}

// Lit une valeur JSON de la table ouverte. Rend undefined si la clé est absente, illisible ou si le stockage est bloqué.
export function loadJson(key: string): unknown {
  return loadJsonDe(tableActive, key); // table ouverte
}

// Écrit une valeur JSON dans la table ouverte. Rend false si l'écriture a échoué.
export function saveJson(key: string, value: unknown): boolean {
  return saveJsonDe(tableActive, key, value); // table ouverte
}
