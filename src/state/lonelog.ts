// Carnets Lonelog gardés sur l'appareil, par storage.ts.
import { sanitizeCarnets } from '../lonelog/sanitize'; // remise en ordre
import type { Carnet } from '../lonelog/model'; // carnet
import { loadJson, saveJson } from './storage'; // mémoire locale

// Lit les carnets (liste vide si rien n'est enregistré ou si c'est abîmé).
export function loadCarnets(): Carnet[] {
  return sanitizeCarnets(loadJson('lonelog.carnets')); // carnets valides
}

// Enregistre les carnets. Rend false si le stockage est bloqué ou plein.
export function saveCarnets(liste: Carnet[]): boolean {
  return saveJson('lonelog.carnets', liste); // écrit
}
