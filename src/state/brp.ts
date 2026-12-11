// Fiches BRP (GodHorizon) gardées sur l'appareil, par storage.ts.
import { sanitizeListe } from '../brp/sanitize'; // remise en ordre
import type { BrpChar } from '../brp/model'; // fiche
import { loadJson, saveJson } from './storage'; // mémoire locale

// Lit les fiches (liste vide si rien n'est enregistré ou si c'est abîmé).
export function loadBrp(): BrpChar[] {
  return sanitizeListe(loadJson('brp.characters')); // fiches valides
}

// Enregistre les fiches. Rend false si le stockage est bloqué ou plein.
export function saveBrp(liste: BrpChar[]): boolean {
  return saveJson('brp.characters', liste); // écrit
}
