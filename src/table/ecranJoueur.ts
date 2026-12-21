// Écran joueur : ce que le MJ envoie à la seconde fenêtre et ce que la fenêtre joueur en fait. Pur, sans DOM : données sérialisables.
// RÈGLE : le joueur ne reçoit JAMAIS que des images déjà masquées (brouillard et caviardage noircis côté MJ) ; le contenu caché ne voyage pas.
import { estImageSure } from './images'; // contrôle des images reçues

export const CANAL = 'myrpgapp-ecran-joueur-1'; // nom du canal entre les deux fenêtres
export const ELEMENTS_MAX = 40; // plafond d'éléments sur l'écran joueur
export const NOM_MAX = 80; // longueur maximale d'un nom
export const COTE_JOUEUR_MAX = 1600; // plus grand côté d'une image envoyée au joueur, en pixels

// Un élément montré au joueur : une image déjà masquée.
export interface ElementJoueur {
  id: string; // identifiant (celui de l'objet sur la table du MJ)
  nom: string; // nom affiché
  image: string; // image « data URL » déjà masquée
  w: number; // largeur en pixels
  h: number; // hauteur en pixels
  maj: number; // numéro de version (le plus grand gagne)
}

// Messages du MJ vers le joueur.
export type MsgMj =
  | { t: 'tout'; elements: ElementJoueur[] } // l'état complet (réponse à « bonjour » ou à l'ouverture)
  | { t: 'maj'; element: ElementJoueur } // un élément ajouté ou changé
  | { t: 'retire'; id: string }; // un élément retiré

// Messages du joueur vers le MJ.
export type MsgJoueur = { t: 'bonjour' }; // « je viens d'ouvrir ma fenêtre, envoie-moi tout »

// Un nombre fini ≥ 1, sinon le repli.
function dim(v: unknown, repli: number): number {
  const n = Math.round(Number(v)); // entier
  return Number.isFinite(n) && n >= 1 ? Math.min(n, 20000) : repli; // sûr
}

// Nettoie un élément reçu ; null s'il est inutilisable (identifiant vide, image douteuse).
export function nettoyerElement(brut: unknown): ElementJoueur | null {
  if (typeof brut !== 'object' || brut === null) return null; // pas un objet
  const o = brut as Record<string, unknown>; // champs
  if (typeof o.id !== 'string' || o.id === '' || o.id.length > 100 || !estImageSure(o.image)) return null; // identifiant ou image refusés
  return {
    id: o.id, nom: typeof o.nom === 'string' && o.nom.trim() !== '' ? o.nom.trim().slice(0, NOM_MAX) : 'Image',
    image: o.image, w: dim(o.w, 1), h: dim(o.h, 1), maj: Number.isFinite(Number(o.maj)) ? Number(o.maj) : 0,
  }; // élément propre
}

// Nettoie un message du MJ ; null si on ne le comprend pas.
export function nettoyerMsgMj(brut: unknown): MsgMj | null {
  if (typeof brut !== 'object' || brut === null) return null; // pas un message
  const o = brut as Record<string, unknown>; // champs
  if (o.t === 'tout' && Array.isArray(o.elements)) return { t: 'tout', elements: o.elements.slice(0, ELEMENTS_MAX).map(nettoyerElement).filter((e): e is ElementJoueur => e !== null) }; // état complet
  if (o.t === 'maj') { const e = nettoyerElement(o.element); return e ? { t: 'maj', element: e } : null; } // un élément
  if (o.t === 'retire' && typeof o.id === 'string') return { t: 'retire', id: o.id }; // retrait
  return null; // inconnu
}

// Nettoie un message du joueur ; null si on ne le comprend pas.
export function nettoyerMsgJoueur(brut: unknown): MsgJoueur | null {
  if (typeof brut !== 'object' || brut === null) return null; // pas un message
  return (brut as Record<string, unknown>).t === 'bonjour' ? { t: 'bonjour' } : null; // seul message connu
}

// Applique un message du MJ à la liste d'éléments du joueur (une version plus ancienne n'écrase pas une plus récente).
export function appliquerMsg(liste: readonly ElementJoueur[], m: MsgMj): ElementJoueur[] {
  if (m.t === 'tout') return m.elements.slice(0, ELEMENTS_MAX); // remplace tout
  if (m.t === 'retire') return liste.filter((e) => e.id !== m.id); // sans lui
  const i = liste.findIndex((e) => e.id === m.element.id); // déjà là ?
  if (i < 0) return liste.length >= ELEMENTS_MAX ? [...liste] : [...liste, m.element]; // nouveau (sous le plafond)
  if (m.element.maj < liste[i].maj) return [...liste]; // ancienne version : ignorée
  return liste.map((e, k) => (k === i ? m.element : e)); // remplacé
}

// Taille d'un côté réduite pour tenir dans COTE_JOUEUR_MAX (jamais d'agrandissement).
export function tailleJoueur(w: number, h: number): { w: number; h: number } {
  const k = Math.min(1, COTE_JOUEUR_MAX / Math.max(1, w, h)); // facteur
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) }; // taille finale
}

// Où un élément est posé sur la table du joueur (repère de sa table) : libre, le joueur le déplace à sa guise.
export interface Place {
  x: number; y: number; w: number; z: number; // coin haut gauche, largeur affichée, ordre d'empilement
}

export const LARGEUR_MIN = 60; // largeur minimale affichée
export const LARGEUR_MAX = 20000; // largeur maximale affichée

// Place de départ d'un nouvel élément : au centre de la zone visible, décalé en escalier pour ne pas cacher le précédent.
export function placeDepart(rang: number, zone: { x: number; y: number; w: number; h: number }, iw: number, ih: number, z: number): Place {
  const k = Math.min(1, (zone.w * 0.7) / Math.max(1, iw), (zone.h * 0.7) / Math.max(1, ih)); // tient dans 70 % de la zone
  const w = Math.max(LARGEUR_MIN, iw * k); // largeur affichée
  const h = (w * ih) / Math.max(1, iw); // hauteur affichée
  const d = (rang % 6) * 28; // décalage en escalier
  return { x: zone.x + zone.w / 2 - w / 2 + d, y: zone.y + zone.h / 2 - h / 2 + d, w, z }; // place
}

// Nettoie les places mémorisées (par identifiant d'élément).
export function nettoyerDisposition(brut: unknown): Record<string, Place> {
  const res: Record<string, Place> = {}; // résultat
  if (typeof brut !== 'object' || brut === null) return res; // rien
  for (const [id, v] of Object.entries(brut as Record<string, unknown>).slice(0, ELEMENTS_MAX * 2)) {
    if (typeof v !== 'object' || v === null) continue; // pas une place
    const p = v as Record<string, unknown>; // champs
    const [x, y, w, z] = [Number(p.x), Number(p.y), Number(p.w), Number(p.z)]; // nombres
    if (![x, y, w, z].every(Number.isFinite)) continue; // illisible
    res[id] = { x: Math.max(-1e6, Math.min(1e6, x)), y: Math.max(-1e6, Math.min(1e6, y)), w: Math.min(LARGEUR_MAX, Math.max(LARGEUR_MIN, w)), z: Math.max(-1e6, Math.min(1e6, z)) }; // place sûre
  }
  return res; // propre
}

// Redimensionne par le coin bas droit en gardant le coin haut gauche (ratio gardé : on ne donne que la nouvelle largeur).
export function redimensionnerPlace(p: Place, largeur: number): Place {
  return { ...p, w: Math.min(LARGEUR_MAX, Math.max(LARGEUR_MIN, Number.isFinite(largeur) ? largeur : p.w)) }; // largeur bornée
}
