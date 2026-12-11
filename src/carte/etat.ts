// État de la carte d'une aventure : lieu d'origine (repère des mètres), position du personnage, temps de jeu, cases vues. Fonctions pures.
// Les cases sont des cases H3 de résolution 8 (identifiants texte) : la carte couvre toute la Terre.
import { voir, type Vus } from './brouillard'; // brouillard
import type { LatLon } from './geo'; // coordonnées
import { cellDe, disqueDe, estCase, type Cell } from '../monde/grille'; // grille mondiale
import { ancienneCleVersCase, ancienneVersCase } from '../monde/ancien'; // anciennes sauvegardes

export const COUT_DEPLACEMENT_MS = 20 * 60_000; // temps de jeu pour passer sur une case voisine à pied et sans difficulté : 20 minutes (une case fait environ 0,9 km)
export const PERIODE_MS = 6 * 3_600_000; // une « période » avancée à la main : 6 heures
export const DEPART: LatLon = { lat: 44.76, lon: -0.64 }; // départ par défaut : Canéjan (Gironde)

// Ce que la carte garde.
export interface EtatCarte {
  origine: LatLon; // point réel qui sert de repère aux mètres (le départ de l'aventure)
  pion: Cell; // case du personnage
  maintenant: number; // temps de jeu (ms depuis 1970)
  vus: Vus; // dernière vue de chaque case
  cartes: CarteManuscrite[]; // cartes manuscrites possédées (objets achetés ou trouvés)
}

// Une carte manuscrite : un objet qui montre, de façon approximative, une zone jamais visitée.
export interface CarteManuscrite {
  id: string; // identifiant
  nom: string; // nom écrit sur le parchemin
  centre: Cell; // case au centre de la zone dessinée
  rayon: number; // rayon de la zone, en cases
}

export const RAYON_CARTE_MAX = 15; // rayon maximal d'une carte manuscrite (en cases de voyage)

// Une case est-elle dessinée sur l'une des cartes manuscrites ?
export function couverte(cartes: CarteManuscrite[], h: Cell, distance: (a: Cell, b: Cell) => number): boolean {
  return cartes.some((c) => distance(c.centre, h) <= c.rayon); // dans le disque d'une carte
}

// Toutes les cases dessinées sur une carte manuscrite.
export function casesDeCarte(c: CarteManuscrite): Cell[] {
  return disqueDe(c.centre, c.rayon); // disque autour du centre
}

// Un état neuf autour d'un point d'origine.
export function etatNeuf(origine: LatLon, maintenant: number): EtatCarte {
  const pion = cellDe(origine); // on commence sur la case du départ
  return { origine, pion, maintenant, vus: voir({}, pion, maintenant), cartes: [] }; // on voit autour de soi
}

// Avance d'une case en prenant un temps donné (voyage : le temps dépend du terrain et du jet).
export function avancer(e: EtatCarte, vers: Cell, ms: number): EtatCarte {
  const maintenant = e.maintenant + Math.max(0, ms); // le trajet prend du temps
  return { ...e, pion: vers, maintenant, vus: voir(e.vus, vers, maintenant) }; // nouvelle position, nouvelle vue
}

// Déplace le personnage sur une case : le temps passe, puis on voit autour de la nouvelle case.
export function deplacer(e: EtatCarte, vers: Cell): EtatCarte {
  return avancer(e, vers, COUT_DEPLACEMENT_MS); // temps de base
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

// Remet en ordre un état lu dans le stockage. Les anciennes sauvegardes (cases locales q, r de 250 m) sont converties en cases H3 ;
// une valeur abîmée donne un état neuf.
export function sanitizeEtat(raw: unknown, maintenant: number): EtatCarte {
  const o = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>; // objet lu
  const og = (typeof o.origine === 'object' && o.origine !== null ? o.origine : {}) as Record<string, unknown>; // origine lue
  const origine = { lat: nombre(og.lat, -85, 85, DEPART.lat), lon: nombre(og.lon, -180, 180, DEPART.lon) }; // origine valide
  const base = etatNeuf(origine, nombre(o.maintenant, 0, 8.64e15, maintenant)); // état neuf comme repli
  let pion = base.pion; // case du personnage
  if (estCase(o.pion)) pion = o.pion; // nouveau format
  else if (typeof o.pion === 'object' && o.pion !== null) { // ancien format : { q, r }
    const p = o.pion as Record<string, unknown>;
    pion = ancienneVersCase(origine, Math.round(nombre(p.q, -100000, 100000, 0)), Math.round(nombre(p.r, -100000, 100000, 0))); // conversion
  }
  const vus: Vus = {}; // cases vues
  if (typeof o.vus === 'object' && o.vus !== null) {
    for (const [k, t] of Object.entries(o.vus as Record<string, unknown>).slice(0, 50000)) {
      if (typeof t !== 'number' || !Number.isFinite(t)) continue; // date abîmée
      const c = estCase(k) ? k : ancienneCleVersCase(origine, k); // nouvelle clé ou ancienne clé convertie
      if (c && (vus[c] === undefined || t > vus[c])) vus[c] = t; // plusieurs anciennes cases peuvent tomber dans une même case H3 : on garde la visite la plus récente
    }
  }
  const cartes: CarteManuscrite[] = (Array.isArray(o.cartes) ? o.cartes : []).slice(0, 50).map((x: Record<string, unknown>, i: number) => {
    const ctr = (x?.centre ?? {}) as Record<string, unknown>; // centre lu
    const ancien = typeof x?.centre === 'object' && x.centre !== null && !estCase(x.centre); // ancien format { q, r }
    const centre = estCase(x?.centre) ? x.centre : ancien ? ancienneVersCase(origine, Math.round(nombre(ctr.q, -100000, 100000, 0)), Math.round(nombre(ctr.r, -100000, 100000, 0))) : pion; // centre en case H3
    const rayon = Math.round(nombre(x?.rayon, 1, 60, 3)) / (ancien ? 2.1 : 1); // les anciens rayons étaient en cases de 250 m
    return {
      id: typeof x?.id === 'string' && x.id ? x.id.slice(0, 40) : `cm${i}`, // identifiant
      nom: typeof x?.nom === 'string' && x.nom ? x.nom.slice(0, 80) : 'Carte manuscrite', // nom
      centre, // centre
      rayon: Math.max(1, Math.min(RAYON_CARTE_MAX, Math.round(rayon))), // rayon borné
    };
  });
  return { origine, pion, maintenant: base.maintenant, vus: Object.keys(vus).length ? vus : voir({}, pion, base.maintenant), cartes }; // état en ordre
}
