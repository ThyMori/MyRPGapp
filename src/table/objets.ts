// Opérations sur les objets de la table : créer, déplacer, redimensionner, empiler, retrouver. Fonctions pures (rendent de nouveaux objets).
import { COORD_MAX, COULEURS, nouvelId, type CouleurNote, type ObjetTable, type Sticky } from './model'; // types
import { redimensionnerCarte } from './cartes'; // une carte garde ses proportions

export const NOTE_W = 200; // largeur d'une note neuve
export const NOTE_H = 160; // hauteur d'une note neuve
export const TAILLE_MIN = { w: 90, h: 70 }; // plus petit qu'une note, on ne la retrouve plus
export const TAILLE_MAX = 2000; // plus grand, c'est une erreur

// Borne un nombre dans [min, max].
function borne(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n)); // valeur bornée
}

// Le plus grand rang d'empilement (0 si la table est vide).
export function zMax(objets: ObjetTable[]): number {
  return objets.reduce((m, o) => Math.max(m, o.z), 0); // maximum
}

// Une note neuve centrée sur le point (cx, cy) du canevas, posée au-dessus de tout.
export function creerNote(objets: ObjetTable[], cx: number, cy: number, couleur: CouleurNote = 'jaune', id: string = nouvelId()): Sticky {
  return {
    id, // identifiant
    type: 'sticky', // type
    x: Math.round(borne(cx - NOTE_W / 2, -COORD_MAX, COORD_MAX)), // coin haut gauche : centrée sur le point
    y: Math.round(borne(cy - NOTE_H / 2, -COORD_MAX, COORD_MAX)), // idem
    w: NOTE_W, // largeur
    h: NOTE_H, // hauteur
    z: zMax(objets) + 1, // dessus
    texte: '', // vide
    couleur, // couleur
  };
}

// Applique un changement à l'objet d'identifiant `id` (les autres sont rendus tels quels).
function changer(objets: ObjetTable[], id: string, f: (o: ObjetTable) => ObjetTable): ObjetTable[] {
  return objets.map((o) => (o.id === id ? f(o) : o)); // liste mise à jour
}

// Déplace un objet de (dx, dy) en unités du canevas.
export function deplacer(objets: ObjetTable[], id: string, dx: number, dy: number): ObjetTable[] {
  return changer(objets, id, (o) => ({ ...o, x: borne(o.x + dx, -COORD_MAX, COORD_MAX), y: borne(o.y + dy, -COORD_MAX, COORD_MAX) })); // nouvelle place
}

// Change la taille d'un objet en tirant son coin bas droit de (dw, dh).
export function redimensionner(objets: ObjetTable[], id: string, dw: number, dh: number): ObjetTable[] {
  return changer(objets, id, (o) => (o.type === 'carte' ? redimensionnerCarte(o, dw, dh) : { ...o, w: borne(o.w + dw, TAILLE_MIN.w, TAILLE_MAX), h: borne(o.h + dh, TAILLE_MIN.h, TAILLE_MAX) })); // nouvelle taille
}

// Met un objet au-dessus de tous les autres (inchangé s'il y est déjà).
export function mettreDevant(objets: ObjetTable[], id: string): ObjetTable[] {
  const cible = objets.find((o) => o.id === id); // l'objet
  if (!cible) return objets; // inconnu
  const autres = objets.filter((o) => o.id !== id); // les autres
  if (cible.z > zMax(autres)) return objets; // déjà dessus
  return changer(objets, id, (o) => ({ ...o, z: zMax(autres) + 1 })); // rang au-dessus
}

// Réécrit le texte d'une note (les autres types sont inchangés).
export function ecrire(objets: ObjetTable[], id: string, texte: string): ObjetTable[] {
  return changer(objets, id, (o) => (o.type === 'sticky' ? { ...o, texte } : o)); // texte remplacé
}

// Change la couleur d'une note.
export function recolorer(objets: ObjetTable[], id: string, couleur: CouleurNote): ObjetTable[] {
  if (!COULEURS.includes(couleur)) return objets; // couleur inconnue : rien
  return changer(objets, id, (o) => (o.type === 'sticky' ? { ...o, couleur } : o)); // couleur remplacée
}

// Retire un objet.
export function retirer(objets: ObjetTable[], id: string): ObjetTable[] {
  return objets.filter((o) => o.id !== id); // liste sans lui
}

// Copie d'une note, décalée de 24 pour qu'on la voie, posée dessus.
export function dupliquerObjet(objets: ObjetTable[], id: string, nouveauId: string = nouvelId()): ObjetTable | null {
  const o = objets.find((x) => x.id === id); // original
  if (!o) return null; // inconnu
  return { ...o, id: nouveauId, x: o.x + 24, y: o.y + 24, z: zMax(objets) + 1 }; // copie
}

// L'objet le plus haut sous le point (x, y) du canevas (null si rien).
export function objetEn(objets: ObjetTable[], x: number, y: number): ObjetTable | null {
  let meilleur: ObjetTable | null = null; // meilleur candidat
  for (const o of objets) {
    const dedans = x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h; // le point est dans l'objet
    if (dedans && (!meilleur || o.z > meilleur.z)) meilleur = o; // le plus haut gagne
  }
  return meilleur;
}

// Objets triés du dessous au dessus (ordre de dessin).
export function ordreDeDessin(objets: ObjetTable[]): ObjetTable[] {
  return [...objets].sort((a, b) => a.z - b.z); // tri stable par rang
}
