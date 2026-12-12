// Logique pure du maillage du globe vu de face : une grille polaire autour du centre de la vue, déjà projetée en pixels.
// Tous les points restent dans l'écran (aucune sphère géante), et la projection est celle de d3 (orthographique).

export interface Maillage {
  positions: Float32Array; // x, y en pixels depuis le centre (y vers le haut), z = 0
  directions: Float32Array; // vecteur unité (x, y, z) du point sur le globe : (cosφ cosλ, sinφ, -cosφ sinλ)
  indices: Uint32Array; // triangles
}

const RAD = Math.PI / 180; // degrés → radians

// Angle (radians) jusqu'où le globe est visible dans l'écran : 90° pour le globe entier, très petit de près.
export function rhoMax(rayonPx: number, demiDiagonalPx: number): number {
  return Math.asin(Math.min(1, demiDiagonalPx / rayonPx)); // distance angulaire du coin de l'écran au centre
}

// Construit la grille : anneaux régulièrement espacés à l'écran (r = rayon·sin ρ), secteurs autour du centre.
export function construireMaillage(lonDeg: number, latDeg: number, rayonPx: number, rho: number, anneaux = 40, secteurs = 96): Maillage {
  const lat0 = latDeg * RAD; // latitude du centre
  const lon0 = lonDeg * RAD; // longitude du centre
  const nb = (anneaux + 1) * secteurs; // nombre de points
  const positions = new Float32Array(nb * 3);
  const directions = new Float32Array(nb * 3);
  const rMax = Math.sin(rho); // sin de l'angle maximal
  for (let i = 0; i <= anneaux; i++) {
    const s = (i / anneaux) * rMax; // sin ρ de l'anneau
    const r = Math.asin(s); // ρ de l'anneau
    for (let j = 0; j < secteurs; j++) {
      const th = (j / secteurs) * 2 * Math.PI; // cap depuis le nord
      const k = (i * secteurs + j) * 3; // position dans les tableaux
      positions[k] = rayonPx * s * Math.sin(th); // x à l'écran
      positions[k + 1] = rayonPx * s * Math.cos(th); // y à l'écran (vers le haut)
      const sinLat = Math.sin(lat0) * Math.cos(r) + Math.cos(lat0) * Math.sin(r) * Math.cos(th); // sin de la latitude du point
      const lat = Math.asin(Math.max(-1, Math.min(1, sinLat))); // latitude
      const lon = lon0 + Math.atan2(Math.sin(th) * Math.sin(r) * Math.cos(lat0), Math.cos(r) - Math.sin(lat0) * sinLat); // longitude
      directions[k] = Math.cos(lat) * Math.cos(lon); // x
      directions[k + 1] = Math.sin(lat); // y
      directions[k + 2] = -Math.cos(lat) * Math.sin(lon); // z
    }
  }
  const indices = new Uint32Array(anneaux * secteurs * 6); // deux triangles par case
  let n = 0; // compteur
  for (let i = 0; i < anneaux; i++) {
    for (let j = 0; j < secteurs; j++) {
      const j2 = (j + 1) % secteurs; // secteur suivant (boucle)
      const a = i * secteurs + j; // point de cet anneau
      const b = i * secteurs + j2; // son voisin
      const c = (i + 1) * secteurs + j; // point de l'anneau suivant
      const d = (i + 1) * secteurs + j2; // son voisin
      indices[n++] = a; indices[n++] = c; indices[n++] = b; // premier triangle
      indices[n++] = b; indices[n++] = c; indices[n++] = d; // second triangle
    }
  }
  return { positions, directions, indices };
}

// Position à l'écran (pixels depuis le centre, y vers le haut) d'un point, ou null s'il est sur la face cachée.
export function pointEcran(lonDeg: number, latDeg: number, lon0Deg: number, lat0Deg: number, rayonPx: number): { x: number; y: number } | null {
  const lat = latDeg * RAD; const lat0 = lat0Deg * RAD; const dl = (lonDeg - lon0Deg) * RAD; // radians
  const cosC = Math.sin(lat0) * Math.sin(lat) + Math.cos(lat0) * Math.cos(lat) * Math.cos(dl); // cosinus de la distance au centre
  if (cosC < 0) return null; // face cachée
  return { x: rayonPx * Math.cos(lat) * Math.sin(dl), y: rayonPx * (Math.cos(lat0) * Math.sin(lat) - Math.sin(lat0) * Math.cos(lat) * Math.cos(dl)) }; // projection orthographique
}
