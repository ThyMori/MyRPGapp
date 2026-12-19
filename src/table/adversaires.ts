// Adversaires / PNJ posés sur la table. Pur, sans DOM, sérialisable.
// Un objet désigne une PHOTOCOPIE (une fiche d'adversaire de la bibliothèque, `copieDe` renseigné) : « Orque #1 », « Orque #2 »… Même feuille 1100 × 851 que les fiches de personnages (mêmes tailles et gestes).
import { COORD_MAX } from './vue'; // limite des coordonnées du canevas
import { OBJETS_MAX } from './objets'; // plafond d'objets
import { FICHE_W_MAX, FICHE_W_MIN, borne, fini, hauteurFiche, largeurFicheDepart } from './fiches'; // géométrie commune

export interface ObjetAdversaire { id: string; type: 'adversaire'; copieId: string; x: number; y: number; w: number; z: number }

// Pose une photocopie centrée sur le point donné (canevas), devant les autres (zMax : plus haut z de la table).
export function poserAdversaire(liste: readonly ObjetAdversaire[], id: string, copieId: string, centre: { x: number; y: number }, largeurVue: number, zMax: number): ObjetAdversaire[] {
  if (liste.length >= OBJETS_MAX) return [...liste]; // plafond
  const w = largeurFicheDepart(largeurVue); const h = hauteurFiche({ w }); // même taille standard que les fiches de personnages
  return [...liste, { id, type: 'adversaire', copieId, x: borne(centre.x - w / 2, -COORD_MAX, COORD_MAX), y: borne(centre.y - h / 2, -COORD_MAX, COORD_MAX), w, z: zMax + 1 }];
}

// Ne garde que les objets dont la photocopie existe encore.
export const garderAdversairesExistants = (liste: readonly ObjetAdversaire[], ids: ReadonlySet<string>): ObjetAdversaire[] => liste.filter((o) => ids.has(o.copieId));

// Nettoie la liste lue du stockage : jamais d'erreur, seuls les objets valides restent.
export function nettoyerAdversairesPoses(brut: unknown): ObjetAdversaire[] {
  if (!Array.isArray(brut)) return [];
  const vus = new Set<string>(); const res: ObjetAdversaire[] = [];
  for (const x of brut.slice(0, OBJETS_MAX)) {
    if (typeof x !== 'object' || x === null) continue;
    const o = x as Record<string, unknown>;
    if (o.type !== 'adversaire' || typeof o.id !== 'string' || o.id === '' || vus.has(o.id) || typeof o.copieId !== 'string' || o.copieId === '') continue;
    vus.add(o.id);
    res.push({ id: o.id, type: 'adversaire', copieId: o.copieId, x: borne(fini(o.x, 0), -COORD_MAX, COORD_MAX), y: borne(fini(o.y, 0), -COORD_MAX, COORD_MAX), w: borne(fini(o.w, 800), FICHE_W_MIN, FICHE_W_MAX), z: borne(fini(o.z, 0), -1_000_000, 1_000_000) });
  }
  return res;
}
