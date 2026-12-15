// Opérations sur les cartes et leurs pins : poser une carte, poser / déplacer / modifier / retirer un pin. Fonctions pures.
import { COORD_MAX, MAX_CARTES, MAX_NOM_PIN, MAX_NOTE_PIN, MAX_PINS, PIN_COULEURS, nouvelId, type Carte, type CouleurPin, type ObjetTable, type Pin } from './model'; // modèle

export const CARTE_COTE_DEPART = 640; // côté le plus long d'une carte neuve, en unités du canevas
export const CARTE_COTE_MIN = 120; // plus petit, on ne la retrouve plus
export const CARTE_COTE_MAX = 4000; // plus grand, c'est une erreur
export const RATIO_MIN = 0.1; // image très haute et étroite
export const RATIO_MAX = 10; // image très large et basse

// Le plus grand rang d'empilement (0 si la table est vide) ; copie locale pour ne pas créer de cycle avec objets.ts.
function zMax(objets: ObjetTable[]): number {
  return objets.reduce((m, o) => Math.max(m, o.z), 0); // maximum
}

// Borne un nombre dans [min, max].
function borne(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n)); // valeur bornée
}

// Ramène un rapport largeur / hauteur dans ses limites (valeur absurde : carré).
export function ratioSur(r: number): number {
  return Number.isFinite(r) && r > 0 ? borne(r, RATIO_MIN, RATIO_MAX) : 1; // rapport sûr
}

// Largeur d'une carte ramenée dans ses limites : le plus petit côté fait au moins CARTE_COTE_MIN, le plus grand au plus CARTE_COTE_MAX.
export function largeurCarte(w: number, ratio: number): number {
  const r = ratioSur(ratio); // rapport sûr
  const min = Math.max(CARTE_COTE_MIN, CARTE_COTE_MIN * r); // largeur minimale (la hauteur aussi doit rester ≥ CARTE_COTE_MIN)
  const max = Math.min(CARTE_COTE_MAX, CARTE_COTE_MAX * r); // largeur maximale (la hauteur aussi doit rester ≤ CARTE_COTE_MAX)
  return borne(Number.isFinite(w) ? w : CARTE_COTE_DEPART, min, max); // largeur sûre
}

// Une carte neuve centrée sur (cx, cy), posée au-dessus de tout (null si la table a déjà trop de cartes).
export function creerCarte(objets: ObjetTable[], cx: number, cy: number, imageId: string, largeurImage: number, hauteurImage: number, nom: string, id: string = nouvelId()): Carte | null {
  if (objets.filter((o) => o.type === 'carte').length >= MAX_CARTES) return null; // trop de cartes
  const ratio = ratioSur(largeurImage / Math.max(1, hauteurImage)); // proportions de l'image
  const w = largeurCarte(ratio >= 1 ? CARTE_COTE_DEPART : CARTE_COTE_DEPART * ratio, ratio); // le côté le plus long vaut CARTE_COTE_DEPART
  const h = w / ratio; // hauteur qui garde les proportions
  return {
    id, // identifiant
    type: 'carte', // type
    x: Math.round(borne(cx - w / 2, -COORD_MAX, COORD_MAX)), // coin haut gauche : centrée sur le point
    y: Math.round(borne(cy - h / 2, -COORD_MAX, COORD_MAX)), // idem
    w: Math.round(w), // largeur
    h: Math.round(w / ratio), // hauteur (recalculée sur la largeur arrondie)
    z: zMax(objets) + 1, // dessus
    imageId, // image
    nom: nom.trim().slice(0, MAX_NOM_PIN), // nom
    ratio, // proportions
    pins: [], // aucun pin
  };
}

// Redimensionne une carte en tirant son coin : la largeur suit le plus grand des deux déplacements, la hauteur garde les proportions.
export function redimensionnerCarte(c: Carte, dw: number, dh: number): Carte {
  const voulue = c.w + (Math.abs(dw) >= Math.abs(dh * c.ratio) ? dw : dh * c.ratio); // largeur voulue (dh converti en largeur)
  const w = largeurCarte(voulue, c.ratio); // largeur bornée
  return { ...c, w: Math.round(w), h: Math.round(w / c.ratio) }; // nouvelle taille
}

// Applique un changement à la carte d'identifiant `id` (les autres objets sont rendus tels quels).
function changerCarte(objets: ObjetTable[], id: string, f: (c: Carte) => Carte): ObjetTable[] {
  return objets.map((o) => (o.id === id && o.type === 'carte' ? f(o) : o)); // liste mise à jour
}

// La carte d'un identifiant (undefined si ce n'est pas une carte).
export function carteDe(objets: ObjetTable[], id: string): Carte | undefined {
  const o = objets.find((x) => x.id === id); // objet
  return o && o.type === 'carte' ? o : undefined; // seulement une carte
}

// Renomme une carte.
export function renommerCarte(objets: ObjetTable[], id: string, nom: string): ObjetTable[] {
  return changerCarte(objets, id, (c) => ({ ...c, nom: nom.trim().slice(0, MAX_NOM_PIN) })); // nom remplacé
}

// Un nom de pin qui n'est pas déjà pris dans la carte (« Pin 1 », « Pin 2 »…).
export function nomPinLibre(pins: Pin[]): string {
  const pris = new Set(pins.map((p) => p.nom.trim().toLowerCase())); // noms pris
  for (let n = pins.length + 1; ; n++) {
    if (!pris.has(`pin ${n}`)) return `Pin ${n}`; // premier libre
  }
}

// Pose un pin au point relatif (px, py) de la carte (null si la carte est inconnue ou pleine).
export function ajouterPin(objets: ObjetTable[], carteId: string, px: number, py: number, couleur: CouleurPin = 'rouge', id: string = nouvelId()): { objets: ObjetTable[]; pin: Pin } | null {
  const c = carteDe(objets, carteId); // la carte
  if (!c || c.pins.length >= MAX_PINS) return null; // impossible
  const pin: Pin = { id, x: borne(px, 0, 1), y: borne(py, 0, 1), nom: nomPinLibre(c.pins), note: '', couleur }; // pin neuf
  return { objets: changerCarte(objets, carteId, (k) => ({ ...k, pins: [...k.pins, pin] })), pin }; // carte mise à jour
}

// Applique un changement à un pin.
function changerPin(objets: ObjetTable[], carteId: string, pinId: string, f: (p: Pin) => Pin): ObjetTable[] {
  return changerCarte(objets, carteId, (c) => ({ ...c, pins: c.pins.map((p) => (p.id === pinId ? f(p) : p)) })); // pin mis à jour
}

// Met un pin au point relatif (px, py) (bords de l'image compris).
export function placerPin(objets: ObjetTable[], carteId: string, pinId: string, px: number, py: number): ObjetTable[] {
  return changerPin(objets, carteId, pinId, (p) => ({ ...p, x: borne(px, 0, 1), y: borne(py, 0, 1) })); // nouvelle place
}

// Change le nom, la note ou la couleur d'un pin (les champs absents restent).
export function modifierPin(objets: ObjetTable[], carteId: string, pinId: string, ch: { nom?: string; note?: string; couleur?: CouleurPin }): ObjetTable[] {
  return changerPin(objets, carteId, pinId, (p) => ({
    ...p, // le reste ne change pas
    nom: ch.nom !== undefined ? ch.nom.slice(0, MAX_NOM_PIN) : p.nom, // nom
    note: ch.note !== undefined ? ch.note.slice(0, MAX_NOTE_PIN) : p.note, // note
    couleur: ch.couleur !== undefined && PIN_COULEURS.includes(ch.couleur) ? ch.couleur : p.couleur, // couleur connue seulement
  }));
}

// Retire un pin.
export function retirerPin(objets: ObjetTable[], carteId: string, pinId: string): ObjetTable[] {
  return changerCarte(objets, carteId, (c) => ({ ...c, pins: c.pins.filter((p) => p.id !== pinId) })); // carte sans lui
}
