// Logique pure du globe (sans DOM ni réseau) : zoom, rotation par le geste, conversions.

export const ZOOM_MIN = 1; // globe entier
export const ZOOM_MAX = 2000; // plafond absolu du zoom (le vrai dernier niveau dépend de l'écran : voir zoomMaxPour)
export const LARGEUR_MIN_KM = 50; // dernier niveau : la largeur de l'écran représente 50 km (ensuite viendra la carte hexagonale)

// Zoom maximal pour que la largeur de l'écran fasse LARGEUR_MIN_KM (logique pure, sans DOM).
export function zoomMaxPour(largeur: number, hauteur: number, km = LARGEUR_MIN_KM): number {
  const petit = Math.min(largeur, hauteur); // plus petit côté de la zone
  if (petit <= 0 || largeur <= 0) return ZOOM_MAX; // zone pas encore mesurée
  const z = (6371 * largeur) / (km * (petit / 2) * 0.92); // rayon voulu = 6371 km × largeur / km, divisé par le rayon au zoom 1
  return borner(z, ZOOM_MIN, ZOOM_MAX); // dans les bornes
}
export const ZOOM_PAYS = 3; // à partir de là, on nomme le pays au centre
export const ZOOM_VILLAGES = 40; // à partir de là, toutes les localités (petites villes comprises)
export const ZOOM_REGION = 10; // à partir de là, on voit les régions du pays au centre

export interface VueGlobe {
  lon: number; // longitude du point au centre (degrés)
  lat: number; // latitude du point au centre (degrés)
  zoom: number; // facteur de zoom (1 = globe entier)
}

// Borne une valeur entre un minimum et un maximum.
export function borner(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v)); // reste dans l'intervalle
}

// Ramène une longitude dans [-180 ; 180[.
export function normaliserLon(lon: number): number {
  return ((((lon + 180) % 360) + 360) % 360) - 180; // modulo positif
}

// Applique un zoom multiplicatif en respectant les bornes.
export function zoomer(vue: VueGlobe, facteur: number, max = ZOOM_MAX): VueGlobe {
  return { ...vue, zoom: borner(vue.zoom * facteur, ZOOM_MIN, max) }; // nouveau zoom borné
}

// Tourne le globe quand le doigt se déplace de (dx, dy) pixels ; rayon = rayon du globe à l'écran (pixels, zoom compris).
export function tourner(vue: VueGlobe, dx: number, dy: number, rayon: number): VueGlobe {
  const degParPixel = 180 / Math.PI / rayon; // degrés d'arc par pixel au centre du globe
  return {
    ...vue,
    lon: normaliserLon(vue.lon - dx * degParPixel), // glisser vers la droite fait défiler la Terre vers la droite
    lat: borner(vue.lat + dy * degParPixel, -85, 85), // glisser vers le bas montre le nord
  };
}

// Recentre la vue sur un point (position de l'utilisateur) sans changer le zoom.
export function centrerSur(vue: VueGlobe, lon: number, lat: number): VueGlobe {
  return { ...vue, lon: normaliserLon(lon), lat: borner(lat, -85, 85) }; // nouveau centre
}

// Le nom du pays doit-il être affiché à ce zoom ?
export function nommerPays(zoom: number): boolean {
  return zoom >= ZOOM_PAYS; // assez près pour parler d'un pays
}

// Les régions du pays au centre doivent-elles être affichées ?
export function montrerRegions(zoom: number): boolean {
  return zoom >= ZOOM_REGION; // assez près pour distinguer les régions
}

// Relit une vue gardée (texte JSON) ; null si le texte est absent ou invalide. Les valeurs sont ramenées dans les bornes.
export function lireVue(brut: string | null): VueGlobe | null {
  if (!brut) return null; // rien de gardé
  try {
    const o = JSON.parse(brut) as Partial<VueGlobe>; // objet lu
    if (![o.lon, o.lat, o.zoom].every((n) => typeof n === 'number' && Number.isFinite(n))) return null; // valeurs invalides
    return { lon: normaliserLon(o.lon as number), lat: borner(o.lat as number, -85, 85), zoom: borner(o.zoom as number, ZOOM_MIN, ZOOM_MAX) }; // dans les bornes
  } catch {
    return null; // JSON illisible
  }
}
