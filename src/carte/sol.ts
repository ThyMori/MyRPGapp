// Sols de la carte d'après OpenStreetMap : types, classement des étiquettes, géométrie simple, choix du sol d'une case. Fonctions pures.
import type { Difficulte } from './voyage'; // difficulté d'étape

export type Sol = 'eau' | 'marais' | 'foret' | 'champ' | 'prairie' | 'urbain' | 'friche'; // sols reconnus

// Nom affiché, couleur de la case et difficulté ajoutée à celle du relief.
export const INFOS_SOL: Record<Sol, { nom: string; couleur: string; plus: number }> = {
  eau: { nom: 'eau', couleur: '#3f6f9b', plus: 3 }, // rivière, lac : très difficile
  marais: { nom: 'marais', couleur: '#5d7a63', plus: 2 }, // terrain détrempé
  foret: { nom: 'forêt', couleur: '#2f5a34', plus: 1 }, // sous-bois
  champ: { nom: 'champs', couleur: '#b3a65a', plus: 0 }, // cultures, vignes, vergers
  prairie: { nom: 'prairie', couleur: '#7fa352', plus: 0 }, // herbe
  urbain: { nom: 'bâti', couleur: '#8a857d', plus: 0 }, // maisons, jardins, routes goudronnées
  friche: { nom: 'friche', couleur: '#8d8060', plus: 1 }, // broussailles, landes, sable
};

// Ordre de priorité quand plusieurs sols se superposent (le premier l'emporte).
export const PRIORITE: Sol[] = ['eau', 'urbain', 'marais', 'foret', 'champ', 'prairie', 'friche'];

// Sol correspondant à un ensemble d'étiquettes OSM (null si l'objet n'en donne pas).
export function solDeTags(t: Record<string, string>): Sol | null {
  if (t.building) return 'urbain'; // un bâtiment
  if (t.natural === 'water' || t.natural === 'bay' || t.waterway === 'riverbank' || t.landuse === 'reservoir' || t.landuse === 'basin') return 'eau'; // plan d'eau
  if (t.natural === 'wetland' || t.natural === 'marsh') return 'marais'; // zone humide
  if (t.natural === 'wood' || t.landuse === 'forest') return 'foret'; // bois
  if (['farmland', 'orchard', 'vineyard', 'plant_nursery', 'greenhouse_horticulture', 'farmyard', 'allotments'].includes(t.landuse)) return 'champ'; // cultures
  if (['meadow', 'grass', 'recreation_ground', 'village_green', 'cemetery'].includes(t.landuse) || t.natural === 'grassland' || ['park', 'garden', 'pitch', 'golf_course'].includes(t.leisure)) return 'prairie'; // herbe
  if (['residential', 'commercial', 'industrial', 'retail', 'construction', 'garages', 'railway'].includes(t.landuse)) return 'urbain'; // zone bâtie
  if (['scrub', 'heath', 'sand', 'bare_rock', 'scree', 'beach'].includes(t.natural) || t.landuse === 'brownfield' || t.landuse === 'quarry') return 'friche'; // sols pauvres
  return null; // rien de reconnu
}

// Point (x, y) à l'intérieur d'un polygone (méthode du rayon).
export function dansPolygone(x: number, y: number, poly: { x: number; y: number }[]): boolean {
  let dedans = false; // résultat
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]; const b = poly[j]; // deux sommets consécutifs
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) dedans = !dedans; // le rayon vers la droite coupe ce côté
  }
  return dedans;
}

// Distance d'un point à une ligne brisée (mêmes unités que les coordonnées).
export function distanceLigne(x: number, y: number, ligne: { x: number; y: number }[]): number {
  let mini = Infinity; // plus petite distance
  for (let i = 1; i < ligne.length; i++) {
    const a = ligne[i - 1]; const b = ligne[i]; // un segment
    const dx = b.x - a.x; const dy = b.y - a.y; // sa direction
    const l2 = dx * dx + dy * dy; // longueur au carré
    const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l2)); // projection bornée au segment
    mini = Math.min(mini, Math.hypot(x - (a.x + t * dx), y - (a.y + t * dy))); // distance à ce segment
  }
  return mini;
}

// Sol d'une case d'après les sols de ses points d'échantillonnage : le plus fréquent ; à égalité, le plus prioritaire.
export function choisirSol(echantillons: (Sol | null)[]): Sol | null {
  const n = new Map<Sol, number>(); // décompte
  for (const s of echantillons) if (s) n.set(s, (n.get(s) ?? 0) + 1); // compte les sols connus
  let meilleur: Sol | null = null; // gagnant
  for (const s of PRIORITE) {
    const c = n.get(s) ?? 0; // effectif de ce sol
    if (c > 0 && (meilleur === null || c > (n.get(meilleur) ?? 0))) meilleur = s; // plus fréquent, ou égal mais déjà plus prioritaire
  }
  return meilleur;
}

// Ce qu'on sait d'une case.
export interface SolCase {
  sol: Sol | null; // sol dominant (null = rien de renseigné dans OSM : on suppose de l'herbe)
  route: boolean; // un chemin ou une route la traverse
}

// Difficulté d'une case : pente + sol, un chemin l'allège d'un cran. Entre 0 et 3.
export function difficulteCase(pente: Difficulte, s: SolCase | undefined): Difficulte {
  if (!s) return pente; // sol inconnu : seule la pente compte
  const plus = s.sol ? INFOS_SOL[s.sol].plus : 0; // supplément du sol
  const total = pente + plus - (s.route && s.sol !== 'eau' ? 1 : 0); // un chemin allège (sauf sur l'eau)
  return Math.max(0, Math.min(3, total)) as Difficulte; // borné
}
