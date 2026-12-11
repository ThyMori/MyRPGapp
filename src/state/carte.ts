// État de la carte (GodHorizon) gardé sur l'appareil, par storage.ts.
import { sanitizeEtat, type EtatCarte } from '../carte/etat'; // remise en ordre
import { loadJson, saveJson } from './storage'; // mémoire locale

// Lit l'état (neuf si rien n'est enregistré ou si c'est abîmé).
export function loadCarte(): EtatCarte {
  return sanitizeEtat(loadJson('carte'), Date.now()); // état valide
}

// Enregistre l'état. Rend false si le stockage est bloqué ou plein.
export function saveCarte(e: EtatCarte): boolean {
  return saveJson('carte', e); // écrit
}
