// État de la carte d'une aventure : lieu d'origine, position du personnage, temps de jeu, cases vues. Fonctions pures.
import { voir, type Vus } from './brouillard'; // brouillard
import type { LatLon } from './geo'; // coordonnées
import type { Hex } from './hex'; // grille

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
}

// Un état neuf autour d'un point d'origine.
export function etatNeuf(origine: LatLon, maintenant: number): EtatCarte {
  const pion = { q: 0, r: 0 }; // on commence au centre
  return { origine, pion, maintenant, vus: voir({}, pion, maintenant) }; // on voit autour de soi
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
  return { origine, pion, maintenant: base.maintenant, vus: Object.keys(vus).length ? vus : voir({}, pion, base.maintenant) }; // état en ordre
}
