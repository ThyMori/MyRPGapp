// Feuilles d'oracle posées sur la table. Pur, sans DOM, sérialisable. Une feuille posée ne copie rien : elle désigne un oracle (oracleId).
import { COORD_MAX } from './vue'; // limite des coordonnées du canevas
import { OBJETS_MAX } from './objets'; // plafond d'objets
import { borne, fini } from './fiches'; // outils de nombres

export const ORACLE_W_DEPART = 360; // largeur à la pose (unités du canevas)
export const ORACLE_RATIO = 1.25; // hauteur = largeur × ce rapport
export const ORACLE_W_MIN = 200; // largeur minimale
export const ORACLE_W_MAX = 1200; // largeur maximale

// Une feuille d'oracle posée. (x, y) = coin haut gauche, w = largeur affichée (la hauteur s'en déduit).
export interface ObjetOracle {
  id: string; type: 'oracle'; oracleId: string; x: number; y: number; w: number; z: number;
}

// Hauteur affichée d'une feuille.
export function hauteurOracle(o: { w: number }): number { return o.w * ORACLE_RATIO; }

// Pose un oracle centré sur le point donné (canevas), devant les autres (zMax : plus haut z de la table).
export function poserOracle(liste: readonly ObjetOracle[], id: string, oracleId: string, centre: { x: number; y: number }, zMax: number): ObjetOracle[] {
  if (liste.length >= OBJETS_MAX) return [...liste]; // plafond
  const w = ORACLE_W_DEPART; const h = hauteurOracle({ w }); // taille de départ
  return [...liste, { id, type: 'oracle', oracleId, x: borne(centre.x - w / 2, -COORD_MAX, COORD_MAX), y: borne(centre.y - h / 2, -COORD_MAX, COORD_MAX), w, z: zMax + 1 }];
}

// Déplace une feuille.
export function deplacerOracle(o: ObjetOracle, dx: number, dy: number): ObjetOracle {
  return { ...o, x: borne(o.x + dx, -COORD_MAX, COORD_MAX), y: borne(o.y + dy, -COORD_MAX, COORD_MAX) };
}

// Change la largeur d'une feuille (facteur), en gardant son centre.
export function zoomerOracle(o: ObjetOracle, facteur: number): ObjetOracle {
  const w = borne(o.w * (Number.isFinite(facteur) && facteur > 0 ? facteur : 1), ORACLE_W_MIN, ORACLE_W_MAX); // nouvelle largeur
  const cx = o.x + o.w / 2; const cy = o.y + hauteurOracle(o) / 2; // centre actuel
  return { ...o, w, x: cx - w / 2, y: cy - hauteurOracle({ w }) / 2 };
}

// Met une feuille à un certain z.
export function ordreOracle(liste: readonly ObjetOracle[], id: string, z: number): ObjetOracle[] { return liste.map((o) => (o.id === id ? { ...o, z } : o)); }

// Retire une feuille.
export function retirerOracle(liste: readonly ObjetOracle[], id: string): ObjetOracle[] { return liste.filter((o) => o.id !== id); }

// Ne garde que les feuilles dont l'oracle existe encore.
export function garderOraclesExistants(liste: readonly ObjetOracle[], ids: ReadonlySet<string>): ObjetOracle[] { return liste.filter((o) => ids.has(o.oracleId)); }

// Nettoie la liste lue du stockage : jamais d'erreur, seules les feuilles valides restent.
export function nettoyerOraclesPoses(brut: unknown): ObjetOracle[] {
  if (!Array.isArray(brut)) return []; // rien d'exploitable
  const vus = new Set<string>(); const res: ObjetOracle[] = [];
  for (const x of brut.slice(0, OBJETS_MAX)) {
    if (typeof x !== 'object' || x === null) continue;
    const o = x as Record<string, unknown>;
    if (o.type !== 'oracle' || typeof o.id !== 'string' || o.id === '' || vus.has(o.id) || typeof o.oracleId !== 'string' || o.oracleId === '') continue;
    vus.add(o.id);
    res.push({ id: o.id, type: 'oracle', oracleId: o.oracleId, x: borne(fini(o.x, 0), -COORD_MAX, COORD_MAX), y: borne(fini(o.y, 0), -COORD_MAX, COORD_MAX), w: borne(fini(o.w, ORACLE_W_DEPART), ORACLE_W_MIN, ORACLE_W_MAX), z: borne(fini(o.z, 0), -1_000_000, 1_000_000) });
  }
  return res;
}
