// Modèle de la « Table de jeu » : un canevas infini sur lequel on pose des objets. Sans DOM ni réseau (code pur, testé).
// Phase 1 : seule la note collante (« sticky ») existe. Les phases suivantes ajouteront d'autres types d'objets
// (carte avec pins, dé, fiche de personnage, lien vers un carnet Lonelog) en suivant le même schéma :
//  1. un type d'objet qui étend ObjetBase, 2. son ajout à TYPES_CONNUS et à ObjetTable, 3. son nettoyage dans sanitize.ts,
//  4. son dessin dans src/screens/table.ts. Un objet d'un type qu'on ne connaît pas (fichier d'une version plus récente) est
//  gardé tel quel (type « inconnu ») et réécrit sans perte : on ne détruit jamais ce qu'on ne comprend pas.

// Couleurs des notes (les teintes réelles sont des variables CSS --note-… de tokens.css).
export const COULEURS = ['jaune', 'rose', 'vert', 'bleu', 'orange', 'blanc'] as const;
export type CouleurNote = (typeof COULEURS)[number]; // l'une des couleurs

// Ce que tout objet de la table possède : un identifiant, une place (x, y = coin haut gauche, en mètres du canevas), une taille, un rang d'empilement.
export interface ObjetBase {
  id: string; // identifiant unique
  x: number; // abscisse du coin haut gauche, dans le repère du canevas
  y: number; // ordonnée du coin haut gauche
  w: number; // largeur
  h: number; // hauteur
  z: number; // rang d'empilement : le plus grand est dessus
}

// Une note collante.
export interface Sticky extends ObjetBase {
  type: 'sticky'; // type d'objet
  texte: string; // contenu
  couleur: CouleurNote; // couleur du papier
}

// Un objet d'un type inconnu de cette version : conservé tel quel pour ne rien perdre.
export interface Inconnu extends ObjetBase {
  type: 'inconnu'; // marque de repli
  typeOrigine: string; // le vrai type, tel qu'écrit dans le fichier
  donnees: Record<string, unknown>; // tous les autres champs, intacts
}

// Tous les objets possibles.
export type ObjetTable = Sticky | Inconnu;

// Les types que cette version sait dessiner et modifier.
export const TYPES_CONNUS = ['sticky'] as const;

// La vue sur le canevas : écran = canevas × zoom + (tx, ty).
export interface Vue {
  tx: number; // décalage horizontal en pixels d'écran
  ty: number; // décalage vertical en pixels d'écran
  zoom: number; // échelle (1 = taille réelle)
}

// Une table de jeu.
export interface TableJeu {
  id: string; // identifiant
  nom: string; // nom donné par le joueur
  vue: Vue; // dernière vue (on retrouve la table comme on l'a laissée)
  objets: ObjetTable[]; // objets posés
  creeLe: number; // date de création (ms)
  modifieLe: number; // date de dernière modification (ms)
}

// Limites (le stockage du navigateur est petit : on borne tout).
export const MAX_TABLES = 50; // nombre de tables
export const MAX_OBJETS = 1000; // objets par table
export const MAX_TEXTE = 5000; // caractères par note
export const MAX_NOM = 80; // caractères du nom d'une table
export const COORD_MAX = 1_000_000; // les objets restent dans un carré de 2 millions de côté (évite les valeurs absurdes)

// Un identifiant neuf.
export function nouvelId(): string {
  const c = (globalThis as { crypto?: Crypto }).crypto; // outil de hasard du navigateur
  if (c?.randomUUID) return c.randomUUID(); // identifiant sûr
  return `id${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`; // repli
}

// Une vue de départ : le coin haut gauche du canevas au coin de l'écran, taille réelle.
export function vueDepart(): Vue {
  return { tx: 0, ty: 0, zoom: 1 }; // neutre
}

// Une table vide.
export function tableNeuve(nom: string, maintenant: number, id: string = nouvelId()): TableJeu {
  return { id, nom: nom.slice(0, MAX_NOM), vue: vueDepart(), objets: [], creeLe: maintenant, modifieLe: maintenant }; // table prête
}
