// Fiches Voyage posées sur la table. Pur, sans DOM, sérialisable. Une fiche posée ne copie rien : elle désigne un voyage de la bibliothèque (voyageId).
import { COORD_MAX } from './vue'; // limite des coordonnées du canevas
import { OBJETS_MAX } from './objets'; // plafond d'objets
import { FICHE_W_MAX, FICHE_W_MIN, borne, fini, hauteurFiche, largeurFicheDepart } from './fiches'; // même feuille (1100 × 851) que les personnages

// Un voyage posé. (x, y) = coin haut gauche, w = largeur affichée (la hauteur s'en déduit).
export interface ObjetVoyage {
  id: string; type: 'voyage'; voyageId: string; x: number; y: number; w: number; z: number;
}

// Pose un voyage centré sur le point donné (canevas), devant les autres (zMax : plus haut z de la table).
export function poserVoyage(
  voyages: readonly ObjetVoyage[], id: string, voyageId: string, centre: { x: number; y: number }, largeurVue: number, zMax: number,
): ObjetVoyage[] {
  if (voyages.length >= OBJETS_MAX) return [...voyages]; // plafond
  const w = largeurFicheDepart(largeurVue); const h = hauteurFiche({ w }); // taille de départ
  return [...voyages, { id, type: 'voyage', voyageId, x: borne(centre.x - w / 2, -COORD_MAX, COORD_MAX), y: borne(centre.y - h / 2, -COORD_MAX, COORD_MAX), w, z: zMax + 1 }];
}

// Ne garde que les voyages qui existent encore dans la bibliothèque.
export function garderVoyagesExistants(v: readonly ObjetVoyage[], ids: ReadonlySet<string>): ObjetVoyage[] { return v.filter((o) => ids.has(o.voyageId)); }

// Nettoie la liste lue du stockage : jamais d'erreur, seuls les voyages valides restent.
export function nettoyerVoyagesPoses(brut: unknown): ObjetVoyage[] {
  if (!Array.isArray(brut)) return []; // rien d'exploitable
  const vus = new Set<string>(); const res: ObjetVoyage[] = [];
  for (const x of brut.slice(0, OBJETS_MAX)) {
    if (typeof x !== 'object' || x === null) continue;
    const o = x as Record<string, unknown>;
    if (o.type !== 'voyage' || typeof o.id !== 'string' || o.id === '' || vus.has(o.id) || typeof o.voyageId !== 'string' || o.voyageId === '') continue;
    vus.add(o.id);
    res.push({ id: o.id, type: 'voyage', voyageId: o.voyageId, x: borne(fini(o.x, 0), -COORD_MAX, COORD_MAX), y: borne(fini(o.y, 0), -COORD_MAX, COORD_MAX), w: borne(fini(o.w, 800), FICHE_W_MIN, FICHE_W_MAX), z: borne(fini(o.z, 0), -1_000_000, 1_000_000) });
  }
  return res;
}
