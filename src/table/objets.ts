// Objets posés sur la table : pour l'instant des cartes (image du menu Cartes). Pur, sans DOM, sérialisable : séparé de l'affichage pour une future synchro multi-joueurs.
import { nettoyerGrille, type GrilleCarte } from './grilleCarte'; // grille d'hexagones de la carte
import { COORD_MAX } from './vue'; // limite des coordonnées du canevas
import { nettoyerBrouillard, type Brouillard } from './brouillard'; // brouillard de guerre

export const OBJETS_MAX = 500; // plafond d'objets sur la table
export const LARGEUR_MIN = 40; // largeur minimale affichée (unités du canevas)
export const LARGEUR_MAX = 20000; // largeur maximale affichée
export const ROGNE_MIN = 0.03; // le cadre de rognage garde au moins 3 % de l'image dans chaque sens

// Le cadre visible de l'image, en fractions de l'image entière (0 à 1). L'image d'origine n'est jamais coupée : seul ce cadre est gardé.
export interface Rogne {
  x: number; // bord gauche
  y: number; // bord haut
  w: number; // largeur
  h: number; // hauteur
}

// Une carte posée sur la table. (x, y) = coin haut gauche du cadre visible, `w` = largeur affichée de ce cadre (la hauteur s'en déduit).
export interface ObjetCarte {
  id: string; // identifiant de l'objet (une carte peut être posée plusieurs fois)
  type: 'carte'; // genre d'objet
  carteId: string; // la carte du menu d'où elle vient
  imageId: string; // l'image dans la banque
  nom: string; // nom affiché
  iw: number; // largeur de l'image en pixels
  ih: number; // hauteur de l'image en pixels
  x: number; // position horizontale (canevas)
  y: number; // position verticale (canevas)
  w: number; // largeur affichée du cadre visible
  z: number; // ordre d'empilement (grand = devant)
  rogne: Rogne; // cadre visible
  grille?: GrilleCarte; // grille d'hexagones de la carte (copie, mise à jour quand on la règle)
  brouillard?: Brouillard; // brouillard de guerre / caviardage (absent = rien de caché)
  joueur?: boolean; // envoyée à l'écran joueur ?
}

// Les poignées : coins (redimensionner) et bords (rogner).
export type Coin = 'no' | 'ne' | 'so' | 'se'; // nord-ouest… sud-est
export type Bord = Coin | 'n' | 's' | 'e' | 'o'; // un coin ou un côté

// Borne un nombre.
function borne(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n)); // dans l'intervalle
}

// Un nombre fini, sinon le repli.
function fini(n: unknown, repli: number): number {
  return typeof n === 'number' && Number.isFinite(n) ? n : repli; // sûr
}

// Le cadre entier (rien de rogné).
export function rogneEntiere(): Rogne {
  return { x: 0, y: 0, w: 1, h: 1 }; // toute l'image
}

// Remet un cadre en ordre : dans l'image, jamais plus petit que le minimum.
export function nettoyerRogne(brut: unknown): Rogne {
  if (typeof brut !== 'object' || brut === null) return rogneEntiere(); // rien : entière
  const r = brut as Record<string, unknown>; // champs
  const w = borne(fini(r.w, 1), ROGNE_MIN, 1); // largeur
  const h = borne(fini(r.h, 1), ROGNE_MIN, 1); // hauteur
  return { x: borne(fini(r.x, 0), 0, 1 - w), y: borne(fini(r.y, 0), 0, 1 - h), w, h }; // reste dans l'image
}

// Hauteur affichée du cadre visible.
export function hauteur(o: ObjetCarte): number {
  return (o.w * (o.rogne.h * o.ih)) / (o.rogne.w * o.iw); // le rapport de l'image rognée est gardé
}

// Taille d'un pixel de l'image sur le canevas.
export function echelle(o: ObjetCarte): number {
  return o.w / (o.rogne.w * o.iw); // largeur affichée / largeur du cadre en pixels
}

export const CARTE_DEPART_MAX = 4000; // largeur de départ maximale d'une carte (unités du canevas)

// Largeur de départ à la pose : l'image à sa résolution native (1 pixel = 1 unité), donc une grande carte (un pays) arrive plus grande qu'une petite (une région). Elle ne dépend PAS du zoom de la table (le 2e paramètre est ignoré, gardé pour ne pas changer les appels).
export function largeurDepart(iw: number, _largeurVue?: number): number {
  return borne(Math.max(1, Number.isFinite(iw) ? iw : 1), LARGEUR_MIN, CARTE_DEPART_MAX); // taille native, bornée
}

// Pose une carte, centrée sur le point donné (canevas), devant les autres.
export function poserCarte(
  objets: readonly ObjetCarte[], id: string,
  carte: { carteId: string; imageId: string; nom: string; w: number; h: number; grille?: GrilleCarte },
  centre: { x: number; y: number }, largeurVue: number,
): ObjetCarte[] {
  if (objets.length >= OBJETS_MAX) return [...objets]; // plafond
  const iw = Math.max(1, Math.round(carte.w)); // largeur de l'image
  const ih = Math.max(1, Math.round(carte.h)); // hauteur de l'image
  const w = largeurDepart(iw, largeurVue); // largeur affichée
  const h = (w * ih) / iw; // hauteur affichée
  const o: ObjetCarte = {
    id, type: 'carte', carteId: carte.carteId, imageId: carte.imageId, nom: carte.nom, iw, ih,
    x: borne(centre.x - w / 2, -COORD_MAX, COORD_MAX), y: borne(centre.y - h / 2, -COORD_MAX, COORD_MAX), w,
    z: zDevant(objets), rogne: rogneEntiere(), ...(carte.grille ? { grille: nettoyerGrille(carte.grille) } : {}),
  }; // l'objet
  return [...objets, o]; // ajouté
}

// Un z qui met devant tout le monde.
export function zDevant(objets: readonly ObjetCarte[]): number {
  return objets.reduce((m, o) => Math.max(m, o.z), 0) + 1; // un cran au-dessus
}

// Un z qui met derrière tout le monde.
export function zDerriere(objets: readonly ObjetCarte[]): number {
  return objets.reduce((m, o) => Math.min(m, o.z), 0) - 1; // un cran en dessous
}

// Met un objet devant ou derrière les autres.
export function changerOrdre(objets: readonly ObjetCarte[], id: string, sens: 'devant' | 'derriere'): ObjetCarte[] {
  const z = sens === 'devant' ? zDevant(objets) : zDerriere(objets); // nouveau z
  return objets.map((o) => (o.id === id ? { ...o, z } : o)); // seul cet objet change
}

// Retire un objet de la table (la carte du menu reste).
export function retirerObjet(objets: readonly ObjetCarte[], id: string): ObjetCarte[] {
  return objets.filter((o) => o.id !== id); // sans lui
}

// Retire les objets dont l'image a été effacée du menu.
export function retirerParImages(objets: readonly ObjetCarte[], imageIds: readonly string[]): ObjetCarte[] {
  const set = new Set(imageIds); // images disparues
  return objets.filter((o) => !set.has(o.imageId)); // sans elles
}

// Met à jour la grille de toutes les copies posées d'une carte.
export function majGrille(objets: readonly ObjetCarte[], carteId: string, grille: GrilleCarte): ObjetCarte[] {
  return objets.map((o) => (o.carteId === carteId ? { ...o, grille: nettoyerGrille(grille) } : o)); // copies à jour
}

// Déplace un objet de (dx, dy) unités du canevas.
export function deplacerObjet(o: ObjetCarte, dx: number, dy: number): ObjetCarte {
  return { ...o, x: borne(o.x + dx, -COORD_MAX, COORD_MAX), y: borne(o.y + dy, -COORD_MAX, COORD_MAX) }; // décalé
}

// Redimensionne par un coin, ratio conservé, le coin opposé reste en place. (dx, dy) = déplacement total du doigt depuis le début (canevas) ; `o` = l'objet au début.
export function redimensionner(o: ObjetCarte, coin: Coin, dx: number, dy: number): ObjetCarte {
  const h = hauteur(o); // hauteur de départ
  const sx = coin.endsWith('e') ? 1 : -1; // le coin est à droite (+) ou à gauche (−)
  const sy = coin.startsWith('s') ? 1 : -1; // le coin est en bas (+) ou en haut (−)
  const aspect = h / o.w; // rapport hauteur / largeur
  const dw = (sx * dx + (sy * dy) / aspect) / 2; // moyenne des deux mouvements, ramenés en largeur
  const w = borne(o.w + dw, LARGEUR_MIN, LARGEUR_MAX); // nouvelle largeur
  const nh = w * aspect; // nouvelle hauteur
  return { ...o, w, x: sx < 0 ? o.x + o.w - w : o.x, y: sy < 0 ? o.y + h - nh : o.y }; // le coin opposé ne bouge pas
}

// Redimensionne autour du centre (pincement) d'un rapport donné.
export function pincerObjet(o: ObjetCarte, rapport: number): ObjetCarte {
  const r = Number.isFinite(rapport) && rapport > 0 ? rapport : 1; // rapport sûr
  const h = hauteur(o); // hauteur de départ
  const w = borne(o.w * r, LARGEUR_MIN, LARGEUR_MAX); // nouvelle largeur
  const nh = (w * h) / o.w; // nouvelle hauteur
  return { ...o, w, x: o.x + o.w / 2 - w / 2, y: o.y + h / 2 - nh / 2 }; // même centre
}

// Rogne par un bord ou un coin : l'image ne bouge pas à l'écran, seul le cadre change. (dx, dy) = déplacement total depuis le début (canevas) ; `o` = l'objet au début.
export function rogner(o: ObjetCarte, bord: Bord, dx: number, dy: number): ObjetCarte {
  const k = echelle(o); // canevas par pixel d'image
  const r = o.rogne; // cadre de départ
  let gauche = r.x; let droite = r.x + r.w; let haut = r.y; let bas = r.y + r.h; // bords de départ
  if (bord.includes('o')) gauche = borne(r.x + dx / (k * o.iw), 0, droite - ROGNE_MIN); // bord gauche
  if (bord.includes('e')) droite = borne(r.x + r.w + dx / (k * o.iw), gauche + ROGNE_MIN, 1); // bord droit
  if (bord.includes('n')) haut = borne(r.y + dy / (k * o.ih), 0, bas - ROGNE_MIN); // bord haut
  if (bord.includes('s')) bas = borne(r.y + r.h + dy / (k * o.ih), haut + ROGNE_MIN, 1); // bord bas
  const n: Rogne = { x: gauche, y: haut, w: droite - gauche, h: bas - haut }; // nouveau cadre
  return { ...o, rogne: n, x: o.x + (gauche - r.x) * o.iw * k, y: o.y + (haut - r.y) * o.ih * k, w: n.w * o.iw * k }; // l'image reste à sa place
}

// Enlève le rognage : toute l'image revient, à la même échelle.
export function sansRogne(o: ObjetCarte): ObjetCarte {
  const k = echelle(o); // échelle actuelle
  return { ...o, rogne: rogneEntiere(), x: o.x - o.rogne.x * o.iw * k, y: o.y - o.rogne.y * o.ih * k, w: o.iw * k }; // image entière
}

// Remet la carte à sa taille d'origine (un pixel d'image = une unité), autour de son centre ; le rognage est gardé.
export function tailleOrigine(o: ObjetCarte): ObjetCarte {
  return pincerObjet(o, (o.rogne.w * o.iw) / o.w); // largeur = celle du cadre en pixels
}

// Nettoie la liste lue du stockage : jamais d'erreur, seuls les objets valides restent.
export function nettoyerObjets(brut: unknown): ObjetCarte[] {
  if (!Array.isArray(brut)) return []; // rien d'exploitable
  const vus = new Set<string>(); // identifiants pris
  const res: ObjetCarte[] = []; // résultat
  for (const x of brut.slice(0, OBJETS_MAX)) {
    if (typeof x !== 'object' || x === null) continue; // pas un objet
    const o = x as Record<string, unknown>; // champs
    if (o.type !== 'carte' || typeof o.id !== 'string' || o.id === '' || vus.has(o.id)) continue; // type inconnu ou identifiant invalide
    if (typeof o.carteId !== 'string' || typeof o.imageId !== 'string' || o.imageId === '') continue; // sans image
    vus.add(o.id); // pris
    const dim = (v: unknown): number => Math.max(1, Math.round(fini(v, 1))); // dimension sûre
    res.push({
      id: o.id, type: 'carte', carteId: o.carteId, imageId: o.imageId,
      nom: typeof o.nom === 'string' ? o.nom.slice(0, 80) : 'Carte', iw: dim(o.iw), ih: dim(o.ih),
      x: borne(fini(o.x, 0), -COORD_MAX, COORD_MAX), y: borne(fini(o.y, 0), -COORD_MAX, COORD_MAX),
      w: borne(fini(o.w, 400), LARGEUR_MIN, LARGEUR_MAX), z: borne(fini(o.z, 0), -1_000_000, 1_000_000),
      rogne: nettoyerRogne(o.rogne), ...(o.grille !== undefined ? { grille: nettoyerGrille(o.grille) } : {}),
      ...(nettoyerBrouillard(o.brouillard) ? { brouillard: nettoyerBrouillard(o.brouillard) } : {}), ...(o.joueur === true ? { joueur: true } : {}),
    }); // objet propre
  }
  return res; // liste propre
}
