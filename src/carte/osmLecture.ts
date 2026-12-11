// Lecture de la réponse d'Overpass (OpenStreetMap) et calcul du sol de chaque case. Fonctions pures, sans réseau.
import { choisirSol, dansPolygone, distanceLigne, solDeTags, type Sol, type SolCase } from './sol'; // sols
import { versMetres, type LatLon } from './geo'; // géographie
import { cle, versPixel, type Hex } from './hex'; // grille

export const RAYON_ROUTE_M = 25; // distance en dessous de laquelle un chemin « traverse » la case
export const RAYON_RIVIERE_M = 12; // distance en dessous de laquelle un cours d'eau compte comme de l'eau

type Pt = { x: number; y: number }; // point en mètres autour de l'origine

// Données utiles d'une réponse : surfaces classées par sol, chemins, cours d'eau.
export interface DonneesOsm {
  surfaces: { sol: Sol; pts: Pt[] }[]; // polygones
  chemins: Pt[][]; // routes, chemins, sentiers
  rivieres: Pt[][]; // cours d'eau étroits
}

// Géométrie Overpass (liste de {lat, lon}) → points en mètres.
function enMetres(origine: LatLon, g: unknown): Pt[] {
  if (!Array.isArray(g)) return []; // pas de géométrie
  return g.filter((p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lon)).map((p) => versMetres(origine, { lat: p.lat, lon: p.lon })); // mètres
}

// Lit la réponse JSON d'Overpass (champ `elements`, avec `out geom`).
export function lireOverpass(json: unknown, origine: LatLon): DonneesOsm {
  const d: DonneesOsm = { surfaces: [], chemins: [], rivieres: [] }; // résultat
  const els = (json as { elements?: unknown })?.elements; // éléments
  if (!Array.isArray(els)) return d; // réponse inattendue
  for (const e of els.slice(0, 20000)) {
    const t: Record<string, string> = e?.tags && typeof e.tags === 'object' ? e.tags : {}; // étiquettes
    if (e.type === 'way') {
      const pts = enMetres(origine, e.geometry); // points du tracé
      if (pts.length < 2) continue; // trop court
      if (t.highway) { d.chemins.push(pts); continue; } // route ou chemin
      if (t.waterway && t.waterway !== 'riverbank') { d.rivieres.push(pts); continue; } // cours d'eau
      const sol = solDeTags(t); // sol de la surface
      if (sol && pts.length >= 4) d.surfaces.push({ sol, pts }); // polygone fermé
    } else if (e.type === 'relation') {
      const sol = solDeTags(t); // sol de la relation
      if (!sol || !Array.isArray(e.members)) continue; // rien à garder
      for (const m of e.members) {
        if (m?.role !== 'outer') continue; // seuls les contours extérieurs (les trous sont ignorés : approximation)
        const pts = enMetres(origine, m.geometry); // contour
        if (pts.length >= 4) d.surfaces.push({ sol, pts }); // polygone
      }
    }
  }
  return d;
}

// Points d'échantillonnage d'une case : le centre et six points vers les sommets.
function echantillons(h: Hex, rayon: number): Pt[] {
  const c = versPixel(h, rayon); // centre en mètres
  const pts: Pt[] = [c]; // le centre d'abord
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 180) * (60 * i - 30); // direction
    pts.push({ x: c.x + 0.6 * rayon * Math.cos(a), y: c.y + 0.6 * rayon * Math.sin(a) }); // point à 60 % du rayon
  }
  return pts;
}

// Sol de chaque case d'après les données lues. Clé = « q,r ».
export function solsDesCases(d: DonneesOsm, cases: Hex[], rayon: number): Record<string, SolCase> {
  const out: Record<string, SolCase> = {}; // résultat
  for (const h of cases) {
    const pts = echantillons(h, rayon); // échantillons
    const sols = pts.map((p) => {
      if (d.rivieres.some((l) => distanceLigne(p.x, p.y, l) <= RAYON_RIVIERE_M)) return 'eau' as Sol; // sur un cours d'eau
      let meilleur: Sol | null = null; // sol de plus haute priorité en ce point
      for (const s of d.surfaces) {
        if (dansPolygone(p.x, p.y, s.pts)) { meilleur = meilleur === null || PRIO(s.sol) < PRIO(meilleur) ? s.sol : meilleur; } // surface qui couvre ce point
      }
      return meilleur;
    });
    const route = pts.some((p) => d.chemins.some((l) => distanceLigne(p.x, p.y, l) <= RAYON_ROUTE_M)); // un chemin passe-t-il ?
    out[cle(h)] = { sol: choisirSol(sols), route }; // sol dominant et chemin
  }
  return out;
}

// Rang de priorité d'un sol (plus petit = plus prioritaire).
function PRIO(s: Sol): number {
  return ['eau', 'urbain', 'marais', 'foret', 'champ', 'prairie', 'friche'].indexOf(s); // position dans la liste
}
