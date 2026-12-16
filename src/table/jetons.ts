// Jetons de personnages posés sur la table (ronds, déplaçables, redimensionnables). Pur, sans DOM, sérialisable.
// Un jeton ne copie rien : il désigne un personnage (persoId). Plusieurs jetons peuvent désigner le même.
import { COORD_MAX } from './vue'; // limite des coordonnées du canevas
import { OBJETS_MAX } from './objets'; // plafond d'objets

export const JETON_W_MIN = 24; // diamètre minimal (unités du canevas)
export const JETON_W_MAX = 4000; // diamètre maximal

// Un jeton posé. (x, y) = coin haut gauche de son carré englobant, w = diamètre.
export interface ObjetJeton {
  id: string; // identifiant de l'objet
  type: 'jeton'; // genre d'objet
  persoId: string; // le personnage représenté
  x: number; // position horizontale (canevas)
  y: number; // position verticale (canevas)
  w: number; // diamètre
  z: number; // ordre d'empilement (grand = devant)
}

const borne = (n: number, min: number, max: number): number => Math.min(max, Math.max(min, n)); // borne un nombre
const fini = (n: unknown, repli: number): number => (typeof n === 'number' && Number.isFinite(n) ? n : repli); // nombre sûr

// Teinte (0 à 359) propre à un personnage : toujours la même pour le même identifiant.
export function teinte(persoId: string): number {
  let h = 7; // graine
  for (let i = 0; i < persoId.length; i++) h = (h * 31 + persoId.charCodeAt(i)) >>> 0; // mélange
  return (h * 137) % 360; // étalé sur le cercle
}

// Nom abrégé pour un jeton : initiales des mots (3 au plus), ou 3 premières lettres d'un mot seul.
export function abrege(nom: string): string {
  const mots = nom.trim().split(/\s+/).filter((m) => m !== ''); // mots du nom
  if (mots.length === 0) return '?'; // pas de nom
  if (mots.length === 1) return [...mots[0]].slice(0, 3).join(''); // un mot : début
  return mots.slice(0, 3).map((m) => [...m][0].toUpperCase()).join(''); // initiales
}

// Diamètre de départ : environ 8 % de ce que l'écran montre (largeurVue en unités du canevas).
export function largeurJetonDepart(largeurVue: number): number {
  const vue = Number.isFinite(largeurVue) && largeurVue > 0 ? largeurVue : 1000; // vue sûre
  return borne(0.08 * vue, JETON_W_MIN, JETON_W_MAX); // taille raisonnable
}

// Pose un jeton centré sur le point donné (canevas), devant les autres (zMax : plus haut z de la table).
export function poserJeton(
  jetons: readonly ObjetJeton[], id: string, persoId: string, centre: { x: number; y: number }, largeurVue: number, zMax: number,
): ObjetJeton[] {
  if (jetons.length >= OBJETS_MAX) return [...jetons]; // plafond
  const w = largeurJetonDepart(largeurVue); // diamètre
  return [...jetons, { id, type: 'jeton', persoId, x: borne(centre.x - w / 2, -COORD_MAX, COORD_MAX), y: borne(centre.y - w / 2, -COORD_MAX, COORD_MAX), w, z: zMax + 1 }]; // ajouté
}

// Déplace un jeton de (dx, dy) unités du canevas.
export function deplacerJeton(o: ObjetJeton, dx: number, dy: number): ObjetJeton {
  return { ...o, x: borne(o.x + dx, -COORD_MAX, COORD_MAX), y: borne(o.y + dy, -COORD_MAX, COORD_MAX) }; // décalé
}

// Redimensionne par le coin bas droit (le coin haut gauche reste) : (dx, dy) = déplacement total depuis le début.
export function redimensionnerJeton(o: ObjetJeton, dx: number, dy: number): ObjetJeton {
  return { ...o, w: borne(o.w + (dx + dy) / 2, JETON_W_MIN, JETON_W_MAX) }; // moyenne des deux mouvements
}

// Redimensionne autour du centre (pincement) d'un rapport donné.
export function pincerJeton(o: ObjetJeton, rapport: number): ObjetJeton {
  const r = Number.isFinite(rapport) && rapport > 0 ? rapport : 1; // rapport sûr
  const w = borne(o.w * r, JETON_W_MIN, JETON_W_MAX); // nouveau diamètre
  return { ...o, w, x: o.x + (o.w - w) / 2, y: o.y + (o.w - w) / 2 }; // même centre
}

// Met un jeton devant ou derrière (z : nouvelle valeur).
export function ordreJeton(jetons: readonly ObjetJeton[], id: string, z: number): ObjetJeton[] {
  return jetons.map((o) => (o.id === id ? { ...o, z } : o)); // seul ce jeton change
}

// Retire UN jeton (le personnage, sa fiche et les autres jetons restent).
export function retirerJeton(jetons: readonly ObjetJeton[], id: string): ObjetJeton[] {
  return jetons.filter((o) => o.id !== id); // sans lui
}

// Ne garde que les jetons dont le personnage existe encore.
export function garderJetons(jetons: readonly ObjetJeton[], persoIds: ReadonlySet<string>): ObjetJeton[] {
  return jetons.filter((o) => persoIds.has(o.persoId)); // sans les disparus
}

// Nettoie la liste lue du stockage : jamais d'erreur.
export function nettoyerJetons(brut: unknown): ObjetJeton[] {
  if (!Array.isArray(brut)) return []; // rien d'exploitable
  const vus = new Set<string>(); // identifiants pris
  const res: ObjetJeton[] = []; // résultat
  for (const x of brut.slice(0, OBJETS_MAX)) {
    if (typeof x !== 'object' || x === null) continue; // pas un objet
    const o = x as Record<string, unknown>; // champs
    if (o.type !== 'jeton' || typeof o.id !== 'string' || o.id === '' || vus.has(o.id)) continue; // type ou identifiant invalide
    if (typeof o.persoId !== 'string' || o.persoId === '') continue; // sans personnage
    vus.add(o.id); // pris
    res.push({
      id: o.id, type: 'jeton', persoId: o.persoId,
      x: borne(fini(o.x, 0), -COORD_MAX, COORD_MAX), y: borne(fini(o.y, 0), -COORD_MAX, COORD_MAX),
      w: borne(fini(o.w, 64), JETON_W_MIN, JETON_W_MAX), z: borne(fini(o.z, 0), -1_000_000, 1_000_000),
    }); // jeton propre
  }
  return res; // liste propre
}
