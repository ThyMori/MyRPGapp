// Lecture des sols dans OpenStreetMap par Overpass, depuis le navigateur. Les cases sont demandées par paquets (« morceaux »).
import { versLatLon, type LatLon } from './geo'; // géographie
import { versPixel, type Hex } from './hex'; // grille
import { lireDetails, lireOverpass, solsDesCases, type Details } from './osmLecture'; // lecture
import type { SolCase } from './sol'; // sol d'une case

export const MORCEAU = 5; // un morceau = un carré de 5 × 5 cases en coordonnées (q, r)
const SERVEURS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']; // serveurs publics, essayés dans l'ordre

// Clé du morceau qui contient une case.
export function morceauDe(h: Hex): string {
  return `${Math.floor(h.q / MORCEAU)},${Math.floor(h.r / MORCEAU)}`; // coordonnées du carré
}

// Les cases d'un morceau.
export function casesDuMorceau(m: string): Hex[] {
  const [mq, mr] = m.split(',').map(Number); // coordonnées du carré
  const out: Hex[] = []; // résultat
  for (let q = mq * MORCEAU; q < (mq + 1) * MORCEAU; q++) for (let r = mr * MORCEAU; r < (mr + 1) * MORCEAU; r++) out.push({ q, r }); // toutes les cases
  return out;
}

// Texte de la requête Overpass pour un rectangle.
function requete(sud: number, ouest: number, nord: number, est: number): string {
  const bb = `${sud.toFixed(5)},${ouest.toFixed(5)},${nord.toFixed(5)},${est.toFixed(5)}`; // rectangle sud,ouest,nord,est
  return `[out:json][timeout:25];(way["landuse"](${bb});way["natural"](${bb});way["leisure"](${bb});way["waterway"](${bb});way["building"](${bb});way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|service|track|path|footway|cycleway|bridleway|living_street)$"](${bb});relation["landuse"](${bb});relation["natural"](${bb}););out geom tags;`; // surfaces, cours d'eau, bâtiments, chemins
}

// Demande les sols d'un morceau. Rend null si aucun serveur n'a répondu (le jeu continue sans sols).
export async function chargerMorceau(origine: LatLon, m: string, rayon: number): Promise<{ sols: Record<string, SolCase>; details: Details } | null> {
  const cases = casesDuMorceau(m); // cases du morceau
  const pts = cases.map((h) => { const c = versPixel(h, rayon); return versLatLon(origine, c.x, c.y); }); // centres
  const marge = 0.003; // environ 300 m de marge pour les surfaces qui débordent
  const sud = Math.min(...pts.map((p) => p.lat)) - marge; const nord = Math.max(...pts.map((p) => p.lat)) + marge; // limites nord-sud
  const ouest = Math.min(...pts.map((p) => p.lon)) - marge; const est = Math.max(...pts.map((p) => p.lon)) + marge; // limites ouest-est
  for (const url of SERVEURS) {
    try {
      const r = await fetch(url, { method: 'POST', body: `data=${encodeURIComponent(requete(sud, ouest, nord, est))}`, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }); // demande
      if (!r.ok) continue; // serveur occupé : on essaie l'autre
      const json = await r.json(); // réponse
      return { sols: solsDesCases(lireOverpass(json, origine), cases, rayon), details: lireDetails(json, origine) }; // sol de chaque case, rivières et bâtiments
    } catch {
      // réseau coupé ou réponse illisible : serveur suivant
    }
  }
  return null; // aucun serveur
}
