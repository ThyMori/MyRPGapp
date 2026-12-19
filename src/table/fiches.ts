// Fiches de personnages posées sur la table. Pur, sans DOM, sérialisable : séparé de l'affichage (futur multi-joueurs).
// Une fiche posée ne copie rien : elle désigne un personnage de la bibliothèque (persoId) et montre la même donnée.
import { COORD_MAX } from './vue'; // limite des coordonnées du canevas
import { OBJETS_MAX } from './objets'; // plafond d'objets

export const FICHE_L = 1100; // largeur de la feuille (unités de la feuille)
export const FICHE_H = 851; // hauteur de la feuille
export const FICHE_W_MIN = 60; // largeur minimale affichée (unités du canevas)
export const FICHE_W_MAX = 20000; // largeur maximale affichée

// Une fiche posée. (x, y) = coin haut gauche, w = largeur affichée (la hauteur s'en déduit).
export interface ObjetFiche {
  id: string; // identifiant de l'objet
  type: 'fiche'; // genre d'objet
  jeu: 'anneau'; // jeu de la fiche
  persoId: string; // le personnage de la bibliothèque
  x: number; // position horizontale (canevas)
  y: number; // position verticale (canevas)
  w: number; // largeur affichée
  z: number; // ordre d'empilement (grand = devant)
}

export const borne = (n: number, min: number, max: number): number => Math.min(max, Math.max(min, n)); // borne un nombre
export const fini = (n: unknown, repli: number): number => (typeof n === 'number' && Number.isFinite(n) ? n : repli); // nombre sûr

// Hauteur affichée d'une fiche (le rapport de la feuille est gardé).
export function hauteurFiche(o: { w: number }): number {
  return (o.w * FICHE_H) / FICHE_L; // largeur × rapport
}

export const FICHE_W_DEPART = 900; // largeur standard à la pose (unités du canevas) : toutes les fiches et tous les voyages arrivent à la même taille

// Largeur de départ à la pose : toujours la même, quel que soit le zoom de la table (le paramètre est ignoré, gardé pour ne pas changer les appels).
export function largeurFicheDepart(_largeurVue?: number): number {
  return FICHE_W_DEPART; // taille standard
}

// Pose une fiche centrée sur le point donné (canevas), devant les autres (zMax : plus haut z de tous les objets de la table).
export function poserFiche(
  fiches: readonly ObjetFiche[], id: string, persoId: string, centre: { x: number; y: number }, largeurVue: number, zMax: number,
): ObjetFiche[] {
  if (fiches.length >= OBJETS_MAX) return [...fiches]; // plafond
  const w = largeurFicheDepart(largeurVue); // largeur affichée
  const h = hauteurFiche({ w }); // hauteur affichée
  const o: ObjetFiche = {
    id, type: 'fiche', jeu: 'anneau', persoId,
    x: borne(centre.x - w / 2, -COORD_MAX, COORD_MAX), y: borne(centre.y - h / 2, -COORD_MAX, COORD_MAX), w, z: zMax + 1,
  }; // l'objet
  return [...fiches, o]; // ajouté
}

// Déplace une fiche de (dx, dy) unités du canevas.
export function deplacerFiche<T extends { x: number; y: number }>(o: T, dx: number, dy: number): T {
  return { ...o, x: borne(o.x + dx, -COORD_MAX, COORD_MAX), y: borne(o.y + dy, -COORD_MAX, COORD_MAX) }; // décalée
}

// Redimensionne par le coin bas droit : le coin haut gauche reste en place. (dx, dy) = déplacement total depuis le début (canevas).
export function redimensionnerFiche<T extends { w: number }>(o: T, dx: number, dy: number): T {
  const aspect = FICHE_H / FICHE_L; // hauteur / largeur
  const dw = (dx + dy / aspect) / 2; // moyenne des deux mouvements, ramenés en largeur
  return { ...o, w: borne(o.w + dw, FICHE_W_MIN, FICHE_W_MAX) }; // nouvelle largeur
}

// Redimensionne autour du centre (pincement) d'un rapport donné.
export function pincerFiche<T extends { x: number; y: number; w: number }>(o: T, rapport: number): T {
  const r = Number.isFinite(rapport) && rapport > 0 ? rapport : 1; // rapport sûr
  const w = borne(o.w * r, FICHE_W_MIN, FICHE_W_MAX); // nouvelle largeur
  return { ...o, w, x: o.x + o.w / 2 - w / 2, y: o.y + hauteurFiche(o) / 2 - hauteurFiche({ w }) / 2 }; // même centre
}

// Met une fiche devant ou derrière (zMax / zMin : extrêmes de tous les objets de la table).
export function ordreFiche<T extends { id: string; z: number }>(fiches: readonly T[], id: string, z: number): T[] {
  return fiches.map((o) => (o.id === id ? { ...o, z } : o)); // seule cette fiche change
}

// Retire une fiche de la table (le personnage reste dans le menu).
export function retirerFiche<T extends { id: string }>(fiches: readonly T[], id: string): T[] {
  return fiches.filter((o) => o.id !== id); // sans elle
}

// Ne garde que les fiches dont le personnage existe encore.
export function garderExistantes(fiches: readonly ObjetFiche[], persoIds: ReadonlySet<string>): ObjetFiche[] {
  return fiches.filter((o) => persoIds.has(o.persoId)); // sans les disparus
}

// Nettoie la liste lue du stockage : jamais d'erreur, seules les fiches valides restent.
export function nettoyerFiches(brut: unknown): ObjetFiche[] {
  if (!Array.isArray(brut)) return []; // rien d'exploitable
  const vus = new Set<string>(); // identifiants pris
  const res: ObjetFiche[] = []; // résultat
  for (const x of brut.slice(0, OBJETS_MAX)) {
    if (typeof x !== 'object' || x === null) continue; // pas un objet
    const o = x as Record<string, unknown>; // champs
    if (o.type !== 'fiche' || o.jeu !== 'anneau' || typeof o.id !== 'string' || o.id === '' || vus.has(o.id)) continue; // type inconnu ou identifiant invalide
    if (typeof o.persoId !== 'string' || o.persoId === '') continue; // sans personnage
    vus.add(o.id); // pris
    res.push({
      id: o.id, type: 'fiche', jeu: 'anneau', persoId: o.persoId,
      x: borne(fini(o.x, 0), -COORD_MAX, COORD_MAX), y: borne(fini(o.y, 0), -COORD_MAX, COORD_MAX),
      w: borne(fini(o.w, 800), FICHE_W_MIN, FICHE_W_MAX), z: borne(fini(o.z, 0), -1_000_000, 1_000_000),
    }); // fiche propre
  }
  return res; // liste propre
}
