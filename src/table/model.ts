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

// Couleurs des pins posés sur une carte (les teintes réelles sont des variables CSS --pin-… de tokens.css).
export const PIN_COULEURS = ['rouge', 'bleu', 'vert', 'jaune', 'violet', 'noir'] as const;
export type CouleurPin = (typeof PIN_COULEURS)[number]; // l'une des couleurs

// Un pin posé sur une carte. Sa place est RELATIVE à l'image (0 = bord gauche / haut, 1 = bord droit / bas) :
// il reste au bon endroit quand on déplace ou qu'on redimensionne la carte.
export interface Pin {
  id: string; // identifiant (unique dans la carte)
  x: number; // abscisse relative, de 0 à 1
  y: number; // ordonnée relative, de 0 à 1
  nom: string; // nom affiché à côté du pin
  note: string; // petit texte libre
  couleur: CouleurPin; // couleur de la tête
}

// Orientation de la grille d'hexagones : « plat » = côté plat en haut (un hexagone au nord, un au sud, quatre en diagonale),
// « sommet » = sommet en haut (un hexagone à l'est, un à l'ouest, quatre en diagonale).
export const ORIENTATIONS = ['plat', 'sommet'] as const;
export type Orientation = (typeof ORIENTATIONS)[number]; // l'une des deux

// Grille d'hexagones posée sur une carte, avec son échelle. Tout est RELATIF à la largeur de la carte : la grille suit quand on
// déplace ou redimensionne la carte.
export interface Grille {
  actif: boolean; // vrai : la grille est dessinée
  orientation: Orientation; // plat ou sommet
  taille: number; // distance entre les centres de deux hexagones voisins, en fraction de la largeur de la carte
  km: number; // la même distance en kilomètres : « 1 hexagone = km km »
  dx: number; // décalage horizontal de la grille, de 0 à 1 (fraction de sa période)
  dy: number; // décalage vertical, de 0 à 1
}

// Outils d'encre : le stylo (trait plein, sensible à la pression) et le surligneur (large, transparent). La gomme n'est pas un trait.
export const OUTILS_ENCRE = ['stylo', 'surligneur'] as const;
export type OutilEncre = (typeof OUTILS_ENCRE)[number]; // l'un des deux

// Couleurs d'encre (les teintes réelles sont des variables CSS --encre-… de tokens.css).
export const ENCRES = ['noir', 'rouge', 'bleu', 'vert', 'jaune'] as const;
export type CouleurEncre = (typeof ENCRES)[number]; // l'une des couleurs

// Un trait d'encre : une suite de points lissée au dessin. Léger : points entiers au dixième près, une seule valeur de pression.
// Unités : celles de l'objet qui le porte (pixels d'une Écriture ; millièmes de la largeur d'une carte, pour que l'encre suive la carte).
export interface Trait {
  o: OutilEncre; // stylo ou surligneur
  c: CouleurEncre; // couleur
  l: number; // largeur de base, dans les unités de l'objet
  k: number; // pression moyenne du stylet, de 0 à 100 (50 = souris ou doigt)
  p: number[]; // x0, y0, x1, y1… (au moins un point)
}

// Une carte : une image posée sur la table, avec ses pins. L'image elle-même n'est PAS dans la table (trop lourde pour le
// stockage local) : elle est gardée à part (IndexedDB, voir src/state/images.ts) et retrouvée par son identifiant.
export interface Carte extends ObjetBase {
  type: 'carte'; // type d'objet
  imageId: string; // identifiant de l'image dans la banque d'images ('' = image absente)
  nom: string; // nom de la carte (« Lannion », « Donjon niveau 2 »…)
  ratio: number; // largeur / hauteur de l'image : la carte garde ses proportions
  pins: Pin[]; // pins posés
  grille?: Grille; // grille d'hexagones et échelle (absente = jamais réglée)
  encre?: Trait[]; // encre écrite directement sur la carte (unités : millièmes de la largeur)
}

// Un bloc d'écriture : une feuille sur la table où l'on écrit au stylet. Les traits sont dans les pixels de la feuille.
export interface Ecriture extends ObjetBase {
  type: 'ecriture'; // type d'objet
  traits: Trait[]; // encre
}

// Le jeu dont vient une fiche posée sur la table : « tor » = écran Personnages, « brp » = Personnages BRP (GodHorizon).
export const JEUX_FICHE = ['tor', 'brp'] as const;
export type JeuFiche = (typeof JEUX_FICHE)[number]; // l'un des deux

// Le genre d'une fiche : personnage joueur ou (plus tard) personnage non joueur.
export const GENRES_FICHE = ['pj', 'pnj'] as const;
export type GenreFiche = (typeof GENRES_FICHE)[number]; // l'un des deux

// Une fiche de personnage posée sur la table, en version « carte » réduite. Elle garde le nom et quelques lignes de résumé
// (copiés de la fiche au moment de la pose, remis à jour chaque fois qu'on rouvre la table) : la fiche complète reste dans son écran.
export interface FicheTable extends ObjetBase {
  type: 'fiche'; // type d'objet
  jeu: JeuFiche; // d'où vient la fiche
  genre: GenreFiche; // PJ ou PNJ
  persoId: string; // identifiant de la fiche complète
  nom: string; // nom du personnage
  lignes: string[]; // résumé (quelques lignes courtes)
}

// D'où vient une page du classeur posée sur la table : un carnet Lonelog ou un oracle.
export const SOURCES_PIECE = ['carnet', 'oracle'] as const;
export type SourcePiece = (typeof SOURCES_PIECE)[number]; // l'une des deux

// Une page du classeur (carnet ou oracle) posée sur la table, en version « carte » consultable : un titre et quelques lignes copiées
// de l'original (remises à jour chaque fois qu'on rouvre la table). L'original reste dans son écran, un clic l'ouvre en gros plan.
export interface PieceTable extends ObjetBase {
  type: 'piece'; // type d'objet
  source: SourcePiece; // carnet ou oracle
  refId: string; // identifiant de l'original
  nom: string; // titre affiché
  lignes: string[]; // extrait (quelques lignes)
}

// Couleurs des pions (les teintes réelles sont des variables CSS --pion-… de tokens.css).
export const PION_COULEURS = ['rouge', 'bleu', 'vert', 'jaune', 'violet', 'noir', 'blanc', 'orange'] as const;
export type CouleurPion = (typeof PION_COULEURS)[number]; // l'une des couleurs

// Formes d'un pion : rond (personnage), carré (objet, jeton), hexagone (unité, monstre).
export const PION_FORMES = ['rond', 'carre', 'hexagone'] as const;
export type FormePion = (typeof PION_FORMES)[number]; // l'une des formes

// Un pion posé sur la table : un petit socle coloré avec une initiale ou un numéro, qu'on prend et qu'on déplace.
// Il peut être lié à une fiche de personnage (jeu + persoId) : un tap l'ouvre, son nom vient de la fiche à la pose.
export interface Pion extends ObjetBase {
  type: 'pion'; // type d'objet
  couleur: CouleurPion; // couleur du socle
  forme: FormePion; // forme du socle
  etiquette: string; // initiale ou numéro affiché (1 à 3 caractères)
  nom: string; // nom lisible (info-bulle, accessibilité)
  lien?: { jeu: JeuFiche; persoId: string }; // fiche de personnage liée
}

// Un objet d'un type inconnu de cette version : conservé tel quel pour ne rien perdre.
export interface Inconnu extends ObjetBase {
  type: 'inconnu'; // marque de repli
  typeOrigine: string; // le vrai type, tel qu'écrit dans le fichier
  donnees: Record<string, unknown>; // tous les autres champs, intacts
}

// Tous les objets possibles.
export type ObjetTable = Sticky | Carte | FicheTable | PieceTable | Ecriture | Pion | Inconnu;

// Les types que cette version sait dessiner et modifier.
export const TYPES_CONNUS = ['sticky', 'carte', 'fiche', 'piece', 'ecriture', 'pion'] as const;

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
  fond?: string; // fond de la table (identifiant de src/table/fond.ts ; absent = sans texture)
  vue: Vue; // dernière vue (on retrouve la table comme on l'a laissée)
  objets: ObjetTable[]; // objets posés
  creeLe: number; // date de création (ms)
  modifieLe: number; // date de dernière modification (ms)
}

// Limites (le stockage du navigateur est petit : on borne tout).
export const MAX_TABLES = 50; // nombre de tables
export const MAX_OBJETS = 1000; // objets par table
export const MAX_TEXTE = 5000; // caractères par note
export const MAX_CARTES = 30; // cartes (images) par table
export const MAX_PINS = 200; // pins par carte
export const MAX_NOM_PIN = 80; // caractères du nom d'un pin ou d'une carte
export const MAX_NOTE_PIN = 2000; // caractères de la note d'un pin
export const MAX_LIGNES_FICHE = 6; // lignes de résumé d'une fiche
export const MAX_LIGNE_FICHE = 80; // caractères par ligne de résumé
export const MAX_LIGNES_PIECE = 16; // lignes d'extrait d'une page du classeur
export const MAX_LIGNE_PIECE = 120; // caractères par ligne d'extrait
export const MAX_TRAITS = 3000; // traits par objet
export const MAX_POINTS_TRAIT = 1500; // points par trait
export const MAX_POINTS_ENCRE = 60000; // points d'encre par objet (le stockage local est petit)
export const MAX_ETIQUETTE = 3; // caractères de l'étiquette d'un pion
export const MAX_PIONS = 200; // pions par table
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
  return { id, nom: nom.slice(0, MAX_NOM), vue: vueDepart(), objets: [], fond: 'bureau', creeLe: maintenant, modifieLe: maintenant }; // table prête
}
