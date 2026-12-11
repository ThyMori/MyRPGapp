// Sols OpenStreetMap déjà lus (gardés sur l'appareil pour ne pas les redemander), par storage.ts.
import type { SolCase } from '../carte/sol'; // sol d'une case
import type { LatLon } from '../carte/geo'; // origine
import type { DetailsStockes, Habitat, Riviere, Route } from '../carte/osmLecture'; // détails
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

// Lit les rivières, routes et habitat gardés pour cette origine.
export function loadDetails(origine: LatLon): DetailsStockes {
  const raw = loadJson('carte.details2') as { lat?: unknown; lon?: unknown; rivieres?: unknown; routes?: unknown; habitat?: unknown } | undefined; // valeur lue
  const vide: DetailsStockes = { rivieres: [], routes: [], habitat: [] }; // repli
  if (!raw || raw.lat !== origine.lat || raw.lon !== origine.lon) return vide; // autre carte
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v); // nombre fini ?
  const ligne = (r: { id?: unknown; w?: unknown; pts?: unknown }) => num(r?.id) && num(r?.w) && Array.isArray(r.pts) && r.pts.every(num); // tracé valide ?
  const rivieres = (Array.isArray(raw.rivieres) ? raw.rivieres : []).filter(ligne).slice(0, 2000) as Riviere[]; // cours d'eau valides
  const routes = (Array.isArray(raw.routes) ? raw.routes : []).filter(ligne).slice(0, 4000) as Route[]; // routes valides
  const habitat = (Array.isArray(raw.habitat) ? raw.habitat : []).filter((h: Habitat) => Array.isArray(h) && h.length === 4 && estCase(h[0]) && num(h[1]) && num(h[2]) && num(h[3])).slice(0, 30000) as Habitat[]; // habitat valide
  return { rivieres, routes, habitat };
}

// Enregistre les rivières, routes et habitat (peut échouer si le stockage est plein : le jeu continue en mémoire).
export function saveDetails(origine: LatLon, d: DetailsStockes): boolean {
  return saveJson('carte.details2', { lat: origine.lat, lon: origine.lon, rivieres: d.rivieres, routes: d.routes, habitat: d.habitat }); // écrit
}
