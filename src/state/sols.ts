// Sols OpenStreetMap déjà lus (gardés sur l'appareil pour ne pas les redemander), par storage.ts.
import type { SolCase } from '../carte/sol'; // sol d'une case
import type { LatLon } from '../carte/geo'; // origine
import type { Batiment, Details, Riviere } from '../carte/osmLecture'; // détails
import { estCase } from '../monde/grille'; // grille mondiale
import { loadJson, saveJson } from './storage'; // mémoire locale

const SOLS_VALIDES = ['eau', 'marais', 'foret', 'champ', 'prairie', 'urbain', 'friche']; // sols connus

// Lit les sols gardés (par case H3 : ils valent pour toutes les cartes, quelle que soit l'origine).
export function loadSols(): Record<string, SolCase> {
  const raw = loadJson('carte.sols.h3') as Record<string, { sol?: unknown; route?: unknown }> | undefined; // valeur lue
  if (typeof raw !== 'object' || raw === null) return {}; // rien de gardé
  const out: Record<string, SolCase> = {}; // résultat
  for (const [k, v] of Object.entries(raw).slice(0, 60000)) {
    if (!estCase(k) || typeof v !== 'object' || v === null) continue; // entrée abîmée
    out[k] = { sol: typeof v.sol === 'string' && SOLS_VALIDES.includes(v.sol) ? (v.sol as SolCase['sol']) : null, route: v.route === true }; // entrée valide
  }
  return out;
}

// Enregistre les sols.
export function saveSols(sols: Record<string, SolCase>): boolean {
  return saveJson('carte.sols.h3', sols); // écrit
}

// Lit les rivières et bâtiments gardés pour cette origine.
export function loadDetails(origine: LatLon): Details {
  const raw = loadJson('carte.details') as { lat?: unknown; lon?: unknown; rivieres?: unknown; batiments?: unknown } | undefined; // valeur lue
  const vide: Details = { rivieres: [], batiments: [] }; // repli
  if (!raw || raw.lat !== origine.lat || raw.lon !== origine.lon) return vide; // autre carte
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v); // nombre fini ?
  const rivieres = (Array.isArray(raw.rivieres) ? raw.rivieres : []).filter((r: Riviere) => num(r?.id) && num(r?.w) && Array.isArray(r.pts) && r.pts.every(num)).slice(0, 2000) as Riviere[]; // cours d'eau valides
  const batiments = (Array.isArray(raw.batiments) ? raw.batiments : []).filter((b: Batiment) => Array.isArray(b) && b.length === 6 && b.every(num)).slice(0, 30000) as Batiment[]; // bâtiments valides
  return { rivieres, batiments };
}

// Enregistre les rivières et bâtiments (peut échouer si le stockage est plein : le jeu continue en mémoire).
export function saveDetails(origine: LatLon, d: Details): boolean {
  return saveJson('carte.details', { lat: origine.lat, lon: origine.lon, rivieres: d.rivieres, batiments: d.batiments }); // écrit
}
