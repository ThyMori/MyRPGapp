// Logique pure de l'outil de mesure du globe (sans DOM ni réseau) : distances sur la sphère.

export type Point = { lon: number; lat: number }; // un point en degrés
const RAYON_TERRE_KM = 6371; // rayon moyen de la Terre

// Distance en km entre deux points, le long du grand cercle (formule de haversine).
export function distanceKm(a: Point, b: Point): number {
  const rad = Math.PI / 180; // degrés → radians
  const dLat = (b.lat - a.lat) * rad; // écart de latitude
  const dLon = (b.lon - a.lon) * rad; // écart de longitude
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2; // haversine
  return 2 * RAYON_TERRE_KM * Math.asin(Math.min(1, Math.sqrt(h))); // distance
}

// Longueur totale d'une ligne brisée, en km.
export function longueurKm(points: Point[]): number {
  let total = 0; // cumul
  for (let i = 1; i < points.length; i++) total += distanceKm(points[i - 1], points[i]); // un segment de plus
  return total;
}

// Texte lisible d'une distance : mètres sous 1 km, une décimale sous 100 km, sinon km entiers.
export function texteDistance(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`; // petits trajets
  if (km < 100) return `${km.toFixed(km < 10 ? 2 : 1).replace('.', ',')} km`; // virgule française
  return `${Math.round(km).toLocaleString('fr-FR')} km`; // grandes distances
}
