// État de la carte d'une aventure : lieu d'origine, position du personnage, temps de jeu, cases vues. Fonctions pures.
import { voir, type Vus } from './brouillard'; // brouillard
import type { LatLon } from './geo'; // coordonnées
import { distance, type Hex } from './hex'; // grille

export const RAYON_HEX_M = 250; // rayon d'un hexagone en mètres (centre → sommet), choisi pour distinguer les bâtiments
export const COUT_DEPLACEMENT_MS = 20 * 60_000; // temps de jeu pour passer sur une case voisine : 20 minutes
export const PERIODE_MS = 6 * 3_600_000; // une « période » avancée à la main : 6 heures
export const DEPART: LatLon = { lat: 44.76, lon: -0.64 }; // départ par défaut : Canéjan (Gironde)

// Ce que la carte garde.
export interface EtatCarte {
  origine: LatLon; // point réel de la case (0, 0)
  pion: Hex; // case du personnage
  maintenant: number; // temps de jeu (ms depuis 1970)
  vus: Vus; // dernière vue de chaque case
  cartes: CarteManuscrite[]; // cartes manuscrites possédées (objets achetés ou trouvés)
}

// Une carte manuscrite : un objet qui montre, de façon approximative, une zone jamais visitée.
export interface CarteManuscrite {
  id: string; // identifiant
  nom: string; // nom écrit sur le parchemin
  centre: Hex; // case au centre de la zone dessinée
  rayon: number; // rayon de la zone, en cases
}

export const RAYON_CARTE_MAX = 30; // rayon maximal d'une carte manuscrite

// Une case est-elle dessinée sur l'une des cartes manuscrites ?
export function couverte(cartes: CarteManuscrite[], h: Hex): boolean {
  return cartes.some((c) => distance(c.centre, h) <= c.rayon); // dans le disque d'une carte
}

// Un état neuf autour d'un point d'origine.
export function etatNeuf(origine: LatLon, maintenant: number): EtatCarte {
  const pion = { q: 0, r: 0 }; // on commence au centre
  return { origine, pion, maintenant, vus: voir({}, pion, maintenant), cartes: [] }; // on voit autour de soi
}

// Déplace le personnage sur une case : le temps passe, puis on voit autour de la nouvelle case.
export function deplacer(e: EtatCarte, vers: Hex): EtatCarte {
  const maintenant = e.maintenant + COUT_DEPLACEMENT_MS; // le trajet prend du temps
  return { ...e, pion: vers, maintenant, vus: voir(e.vus, vers, maintenant) }; // nouvelle position, nouvelle vue
}

// Avance d'une case en prenant un temps donné (voyage : le temps dépend du terrain et du jet).
export function avancer(e: EtatCarte, vers: Hex, ms: number): EtatCarte {
  const maintenant = e.maintenant + Math.max(0, ms); // le trajet prend du temps
  return { ...e, pion: vers, maintenant, vus: voir(e.vus, vers, maintenant) }; // nouvelle position, nouvelle vue
}

// Fait passer le temps (le personnage reste et continue de voir autour de lui).
export function attendre(e: EtatCarte, ms: number): EtatCarte {
  const maintenant = e.maintenant + Math.max(0, ms); // jamais en arrière
  return { ...e, maintenant, vus: voir(e.vus, e.pion, maintenant) }; // la vue autour du personnage est rafraîchie
}

// Moment de la journée d'après l'heure de jeu (heure locale de l'appareil).
export function periode(ms: number): 'Nuit' | 'Aube' | 'Jour' | 'Crépuscule' {
  const h = new Date(ms).getHours(); // heure locale
  if (h < 6 || h >= 21) return 'Nuit'; // de 21 h à 6 h
  if (h < 9) return 'Aube'; // de 6 h à 9 h
  if (h < 18) return 'Jour'; // de 9 h à 18 h
  return 'Crépuscule'; // de 18 h à 21 h
}

// Nombre fini dans des bornes, sinon repli.
function nombre(v: unknown, min: number, max: number, repli: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : repli; // borné
}

// Remet en ordre un état lu dans le stockage (une valeur abîmée donne un état neuf).
export function sanitizeEtat(raw: unknown, maintenant: number): EtatCarte {
  const o = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>; // objet lu
  const og = (typeof o.origine === 'object' && o.origine !== null ? o.origine : {}) as Record<string, unknown>; // origine lue
  const origine = { lat: nombre(og.lat, -85, 85, DEPART.lat), lon: nombre(og.lon, -180, 180, DEPART.lon) }; // origine valide
  const base = etatNeuf(origine, nombre(o.maintenant, 0, 8.64e15, maintenant)); // état neuf comme repli
  const p = (typeof o.pion === 'object' && o.pion !== null ? o.pion : {}) as Record<string, unknown>; // pion lu
  const pion = { q: Math.round(nombre(p.q, -100000, 100000, 0)), r: Math.round(nombre(p.r, -100000, 100000, 0)) }; // case valide
  const vus: Vus = {}; // cases vues
  if (typeof o.vus === 'object' && o.vus !== null) {
    for (const [k, t] of Object.entries(o.vus as Record<string, unknown>).slice(0, 20000)) {
      if (/^-?\d+,-?\d+$/.test(k) && typeof t === 'number' && Number.isFinite(t)) vus[k] = t; // case bien formée
    }
  }
  const cartes: CarteManuscrite[] = (Array.isArray(o.cartes) ? o.cartes : []).slice(0, 50).map((x: Record<string, unknown>, i: number) => ({
    id: typeof x?.id === 'string' && x.id ? x.id.slice(0, 40) : `cm${i}`, // identifiant
    nom: typeof x?.nom === 'string' && x.nom ? x.nom.slice(0, 80) : 'Carte manuscrite', // nom
    centre: { q: Math.round(nombre(((x?.centre ?? {}) as Record<string, unknown>).q, -100000, 100000, 0)), r: Math.round(nombre(((x?.centre ?? {}) as Record<string, unknown>).r, -100000, 100000, 0)) }, // centre
    rayon: Math.round(nombre(x?.rayon, 1, RAYON_CARTE_MAX, 6)), // rayon
  }));
  return { origine, pion, maintenant: base.maintenant, vus: Object.keys(vus).length ? vus : voir({}, pion, base.maintenant), cartes }; // état en ordre
}
