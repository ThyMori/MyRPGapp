// Lecture des sols dans OpenStreetMap par Overpass, depuis le navigateur. Les cases sont demandées par « morceaux » (une case H3 de résolution 6 = 49 cases de voyage).
import { echantillonsDeCase } from './echantillons'; // points de lecture
import type { LatLon } from './geo'; // coordonnées
import { habitatDesCases, lireDetails, lireOverpass, solsDesCases, type DetailsStockes } from './osmLecture'; // lecture
import type { SolCase } from './sol'; // sol d'une case
import { casesDuMorceau, contourDe, type Cell } from '../monde/grille'; // grille mondiale

const SERVEURS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']; // serveurs publics, essayés dans l'ordre

// Texte de la requête Overpass pour un rectangle.
function requete(sud: number, ouest: number, nord: number, est: number): string {
  const bb = `${sud.toFixed(5)},${ouest.toFixed(5)},${nord.toFixed(5)},${est.toFixed(5)}`; // rectangle sud,ouest,nord,est
  return `[out:json][timeout:25];(way["landuse"](${bb});way["natural"](${bb});way["leisure"](${bb});way["waterway"](${bb});way["building"](${bb});way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|service|track|path|footway|cycleway|bridleway|living_street)$"](${bb});relation["landuse"](${bb});relation["natural"](${bb}););out geom tags;`; // surfaces, cours d'eau, bâtiments, chemins
}

// Demande les sols d'un morceau. Rend null si aucun serveur n'a répondu (le jeu continue sans sols).
export async function chargerMorceau(origine: LatLon, m: Cell): Promise<{ sols: Record<string, SolCase>; details: DetailsStockes } | null> {
  const cases = casesDuMorceau(m); // cases de voyage du morceau
  const sommets = cases.flatMap((c) => contourDe(c)); // tous les sommets
  const marge = 0.003; // environ 300 m de marge pour les surfaces qui débordent
  const sud = Math.min(...sommets.map((p) => p.lat)) - marge; const nord = Math.max(...sommets.map((p) => p.lat)) + marge; // limites nord-sud
  const ouest = Math.min(...sommets.map((p) => p.lon)) - marge; const est = Math.max(...sommets.map((p) => p.lon)) + marge; // limites ouest-est
  for (const url of SERVEURS) {
    try {
      const r = await fetch(url, { method: 'POST', body: `data=${encodeURIComponent(requete(sud, ouest, nord, est))}`, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }); // demande
      if (!r.ok) continue; // serveur occupé : on essaie l'autre
      const json = await r.json(); // réponse
      const ech: Record<string, { x: number; y: number }[]> = {}; // points de chaque case
      for (const c of cases) ech[c] = echantillonsDeCase(c, origine); // calcul des points
      const det = lireDetails(json, origine); // rivières, routes, bâtiments
      return { sols: solsDesCases(lireOverpass(json, origine), ech), details: { rivieres: det.rivieres, routes: det.routes, habitat: habitatDesCases(det.batiments, origine, new Set(cases)) } }; // sol de chaque case, rivières, routes et habitat par case
    } catch {
      // réseau coupé ou réponse illisible : serveur suivant
    }
  }
  return null; // aucun serveur
}
