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

// ---- Détails dessinés : rivières qui serpentent et bâtiments un à un.
export const LARGEUR_EAU: Record<string, number> = { river: 16, canal: 10, stream: 5, drain: 3, ditch: 2 }; // largeur approximative (m) selon le type de cours d'eau
export const MAX_BATIMENTS = 900; // plafond par réponse
export const MAX_PTS_RIVIERE = 500; // plafond de points par cours d'eau

// Un cours d'eau : identifiant OSM, largeur (m) et points [x0, y0, x1, y1…] en mètres entiers.
export interface Riviere { id: number; w: number; pts: number[] }
// Un bâtiment : [identifiant, x, y, largeur, longueur, angle en degrés] (mètres entiers).
export type Batiment = [number, number, number, number, number, number];
export interface Details { rivieres: Riviere[]; batiments: Batiment[] }

// Ne garde qu'un point tous les `ecart` mètres (et toujours le dernier) : allège sans perdre les méandres.
export function alleger(pts: Pt[], ecart: number): Pt[] {
  if (pts.length <= 2) return pts; // rien à alléger
  const out: Pt[] = [pts[0]]; // premier point
  for (let i = 1; i < pts.length - 1; i++) if (Math.hypot(pts[i].x - out[out.length - 1].x, pts[i].y - out[out.length - 1].y) >= ecart) out.push(pts[i]); // assez loin du précédent
  out.push(pts[pts.length - 1]); // dernier point
  return out;
}

// Empreinte d'un bâtiment : centre, dimensions et orientation (d'après son côté le plus long).
export function empreinte(pts: Pt[]): { x: number; y: number; w: number; l: number; ang: number } {
  const n = pts.length - 1 > 2 ? pts.length - 1 : pts.length; // le polygone est fermé : on ignore le point répété
  let cx = 0; let cy = 0; // centre
  for (let i = 0; i < n; i++) { cx += pts[i].x; cy += pts[i].y; }
  cx /= n; cy /= n;
  let best = 0; let ang = 0; // côté le plus long
  for (let i = 0; i < n; i++) { const a = pts[i]; const b = pts[(i + 1) % n]; const d = Math.hypot(b.x - a.x, b.y - a.y); if (d > best) { best = d; ang = Math.atan2(b.y - a.y, b.x - a.x); } }
  const ca = Math.cos(ang); const sa = Math.sin(ang); // axes
  let u0 = Infinity; let u1 = -Infinity; let v0 = Infinity; let v1 = -Infinity; // étendues le long et en travers
  for (let i = 0; i < n; i++) { const u = (pts[i].x - cx) * ca + (pts[i].y - cy) * sa; const v = -(pts[i].x - cx) * sa + (pts[i].y - cy) * ca; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  return { x: cx, y: cy, l: u1 - u0, w: v1 - v0, ang: (ang * 180) / Math.PI }; // résultat
}

// Lit rivières et bâtiments d'une réponse Overpass.
export function lireDetails(json: unknown, origine: LatLon): Details {
  const d: Details = { rivieres: [], batiments: [] }; // résultat
  const els = (json as { elements?: unknown })?.elements; // éléments
  if (!Array.isArray(els)) return d; // réponse inattendue
  for (const e of els.slice(0, 20000)) {
    if (e?.type !== 'way' || !Number.isFinite(e.id)) continue; // seuls les tracés
    const t: Record<string, string> = e.tags && typeof e.tags === 'object' ? e.tags : {}; // étiquettes
    const pts = enMetres(origine, e.geometry); // points en mètres
    if (pts.length < 2) continue; // trop court
    if (t.waterway && LARGEUR_EAU[t.waterway] !== undefined && d.rivieres.length < 400) {
      const a = alleger(pts, 12).slice(0, MAX_PTS_RIVIERE); // allégé
      d.rivieres.push({ id: e.id, w: LARGEUR_EAU[t.waterway], pts: a.flatMap((p) => [Math.round(p.x), Math.round(p.y)]) }); // cours d'eau
    } else if (t.building && pts.length >= 4 && d.batiments.length < MAX_BATIMENTS) {
      const f = empreinte(pts); // empreinte
      if (f.w < 2 || f.l < 2) continue; // trop petit pour être une maison
      d.batiments.push([e.id, Math.round(f.x), Math.round(f.y), Math.round(f.w), Math.round(f.l), Math.round(f.ang)]); // bâtiment
    }
  }
  return d;
}
