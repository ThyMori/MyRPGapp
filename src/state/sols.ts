// Sols OpenStreetMap déjà lus (gardés sur l'appareil pour ne pas les redemander), par storage.ts.
import type { SolCase } from '../carte/sol'; // sol d'une case
import type { LatLon } from '../carte/geo'; // origine
import { loadJson, saveJson } from './storage'; // mémoire locale

const SOLS_VALIDES = ['eau', 'marais', 'foret', 'champ', 'prairie', 'urbain', 'friche']; // sols connus

// Lit les sols gardés pour cette origine (vide si l'origine a changé ou si c'est abîmé).
export function loadSols(origine: LatLon): Record<string, SolCase> {
  const raw = loadJson('carte.sols') as { lat?: unknown; lon?: unknown; sols?: unknown } | undefined; // valeur lue
  if (!raw || raw.lat !== origine.lat || raw.lon !== origine.lon || typeof raw.sols !== 'object' || raw.sols === null) return {}; // autre carte
  const out: Record<string, SolCase> = {}; // résultat
  for (const [k, v] of Object.entries(raw.sols as Record<string, { sol?: unknown; route?: unknown }>).slice(0, 20000)) {
    if (!/^-?\d+,-?\d+$/.test(k) || typeof v !== 'object' || v === null) continue; // entrée abîmée
    out[k] = { sol: typeof v.sol === 'string' && SOLS_VALIDES.includes(v.sol) ? (v.sol as SolCase['sol']) : null, route: v.route === true }; // entrée valide
  }
  return out;
}

// Enregistre les sols pour cette origine.
export function saveSols(origine: LatLon, sols: Record<string, SolCase>): boolean {
  return saveJson('carte.sols', { lat: origine.lat, lon: origine.lon, sols }); // écrit
}
