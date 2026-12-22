// Jetons de personnages posés sur la table (ronds, déplaçables, redimensionnables). Pur, sans DOM, sérialisable.
// Un jeton ne copie rien : il désigne un personnage (persoId). Plusieurs jetons peuvent désigner le même.
import { COORD_MAX } from './vue'; // limite des coordonnées du canevas
import { OBJETS_MAX, type ObjetCarte } from './objets'; // plafond d'objets, carte posée

export const JETON_W_MIN = 8; // diamètre minimal (unités du canevas)
export const JETON_W_MAX = 4000; // diamètre maximal
export const JETON_PX_MIN = 32; // diamètre minimal À L'ÉCRAN pour qu'un jeton se déplace (un doigt ou une souris le saisit alors sans hésiter) ; en dessous, le glisser déplace la table

// Le jeton (diamètre w en unités du canevas) est-il assez grand à l'écran pour être déplacé ?
export function jetonDeplacable(w: number, zoom: number): boolean {
  return Number.isFinite(w) && Number.isFinite(zoom) && w * zoom >= JETON_PX_MIN;
}

// Un jeton posé. (x, y) = coin haut gauche de son carré englobant, w = diamètre.
export interface ObjetJeton {
  id: string; // identifiant de l'objet
  type: 'jeton'; // genre d'objet
  persoId: string; // le personnage représenté (le premier, si plusieurs sont associés)
  liens: string[]; // les autres personnages associés à ce jeton (« camembert »), vide pour un jeton simple
  x: number; // position horizontale (canevas)
  y: number; // position verticale (canevas)
  w: number; // diamètre
  angle: number | null; // direction « regardée » en degrés (0 = haut de la table, sens horaire) ; null = pas de flèche
  z: number; // ordre d'empilement (grand = devant)
  visible?: boolean; // montré sur l'écran joueur (les jetons des PJ autorisés le sont toujours ; absent = caché)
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

export const JETON_W_DEPART = 48; // diamètre standard d'un jeton sans carte à grille (unités du canevas)

// Diamètre de départ sans carte : le standard, mais jamais trop petit À L'ÉCRAN pour être déplacé (si on a beaucoup dézoomé, il grossit juste ce qu'il faut). `zoom` absent : le standard.
export function largeurJetonDepart(_largeurVue?: number, zoom?: number): number {
  const mini = zoom !== undefined && Number.isFinite(zoom) && zoom > 0 ? (JETON_PX_MIN + 4) / zoom : 0; // diamètre qui donne 36 px à l'écran
  return borne(Math.max(JETON_W_DEPART, mini), JETON_W_MIN, JETON_W_MAX); // standard ou juste assez grand
}

// Diamètre à la pose : si le point tombe sur une carte dont la grille d'hexagones est active (la plus en avant), le jeton tient dans un hexagone (60 % de leur écart) ; sinon taille de départ.
export function largeurJeton(cartes: readonly ObjetCarte[], point: { x: number; y: number }, largeurVue: number, dernier?: number, zoom?: number): number {
  let choix: ObjetCarte | null = null; // carte à grille la plus en avant sous le point
  for (const c of cartes) {
    if (!c.grille?.actif) continue; // pas de grille
    const h = (c.w * (c.rogne.h * c.ih)) / (c.rogne.w * c.iw); // hauteur affichée
    if (point.x < c.x || point.x > c.x + c.w || point.y < c.y || point.y > c.y + h) continue; // hors de la carte
    if (!choix || c.z >= choix.z) choix = c; // la plus devant
  }
  if (!choix?.grille) return dernier !== undefined && dernier > 0 ? dernier : largeurJetonDepart(largeurVue, zoom); // pas de grille réglée : la taille du dernier jeton posé (réglée à la main sur les hexagones imprimés), sinon petite
  const largeurImage = choix.w / choix.rogne.w; // largeur de l'image entière sur le canevas
  return borne(0.6 * choix.grille.taille * largeurImage, JETON_W_MIN, JETON_W_MAX); // un jeton par hexagone
}

// Pose un jeton de diamètre `w` centré sur le point donné (canevas), devant les autres (zMax : plus haut z de la table).
export function poserJeton(
  jetons: readonly ObjetJeton[], id: string, persoId: string, centre: { x: number; y: number }, w: number, zMax: number,
): ObjetJeton[] {
  if (jetons.length >= OBJETS_MAX) return [...jetons]; // plafond
  const d = borne(w, JETON_W_MIN, JETON_W_MAX); // diamètre
  return [...jetons, { id, type: 'jeton', persoId, x: borne(centre.x - d / 2, -COORD_MAX, COORD_MAX), y: borne(centre.y - d / 2, -COORD_MAX, COORD_MAX), w: d, angle: null, liens: [], z: zMax + 1 }]; // ajouté
}

// Tous les personnages d'un jeton (un seul, ou plusieurs s'il est associé).
export function persosDe(o: Pick<ObjetJeton, 'persoId' | 'liens'>): string[] {
  return [o.persoId, ...o.liens]; // le premier puis les liés
}

// Le jeton « sous » le jeton `o` quand on le lâche : un autre jeton dont le centre est assez proche (le plus en avant), à condition qu'il apporte au moins un personnage de plus.
export function jetonSous(jetons: readonly ObjetJeton[], o: ObjetJeton): ObjetJeton | null {
  let choix: ObjetJeton | null = null;
  const cx = o.x + o.w / 2; const cy = o.y + o.w / 2; // centre du jeton lâché
  for (const j of jetons) {
    if (j.id === o.id) continue; // lui-même
    const d = Math.hypot(j.x + j.w / 2 - cx, j.y + j.w / 2 - cy); // distance des centres
    if (d > Math.max(j.w, o.w) / 2) continue; // pas l'un sur l'autre
    if (persosDe(o).every((p) => persosDe(j).includes(p))) continue; // rien de nouveau à associer
    if (!choix || j.z >= choix.z) choix = j; // le plus devant
  }
  return choix;
}

// Associe le jeton `source` au jeton `cible` : la cible reprend les personnages de la source, la source disparaît.
export function associerJetons(jetons: readonly ObjetJeton[], cibleId: string, sourceId: string): ObjetJeton[] {
  const src = jetons.find((j) => j.id === sourceId); const cib = jetons.find((j) => j.id === cibleId);
  if (!src || !cib || src.id === cib.id) return [...jetons]; // rien à faire
  const tous = [...new Set([...persosDe(cib), ...persosDe(src)])].slice(0, 12); // sans doublon
  return jetons.filter((j) => j.id !== sourceId).map((j) => (j.id === cibleId ? { ...j, persoId: tous[0], liens: tous.slice(1) } : j)); // un seul jeton en camembert
}

// Retire un personnage d'un jeton associé : il reçoit son propre jeton juste à côté (nouvelId). S'il ne reste qu'un personnage, le jeton redevient simple.
export function dissocierJeton(jetons: readonly ObjetJeton[], id: string, persoId: string, nouvelId: string): ObjetJeton[] {
  const o = jetons.find((j) => j.id === id);
  if (!o || !persosDe(o).includes(persoId) || o.liens.length === 0) return [...jetons]; // pas associé
  const reste = persosDe(o).filter((p) => p !== persoId); // ceux qui restent
  const seul: ObjetJeton = { ...o, id: nouvelId, persoId, liens: [], angle: null, x: borne(o.x + o.w * 1.15, -COORD_MAX, COORD_MAX), z: o.z + 1 }; // le jeton du personnage retiré
  return [...jetons.map((j) => (j.id === id ? { ...j, persoId: reste[0], liens: reste.slice(1) } : j)), seul]; // le jeton garde les autres
}

// Angle (degrés, 0 = haut, sens horaire, 0 à 360) de la direction (dx, dy) à l'écran.
export function angleVers(dx: number, dy: number): number {
  return ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360; // 0 = vers le haut
}

// Règle l'orientation d'un jeton (null = sans flèche).
export function orienterJeton(o: ObjetJeton, angle: number | null): ObjetJeton {
  return { ...o, angle: angle === null || !Number.isFinite(angle) ? null : ((angle % 360) + 360) % 360 }; // 0 à 360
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
  const res: ObjetJeton[] = []; // résultat
  for (const o of jetons) {
    const reste = persosDe(o).filter((p) => persoIds.has(p)); // personnages qui existent encore
    if (reste.length === 0) continue; // plus personne : le jeton disparaît
    res.push(reste.length === persosDe(o).length ? o : { ...o, persoId: reste[0], liens: reste.slice(1) }); // jeton allégé
  }
  return res;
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
      liens: (Array.isArray(o.liens) ? o.liens : []).filter((x): x is string => typeof x === 'string' && x !== '' && x !== o.persoId).filter((x, i, a) => a.indexOf(x) === i).slice(0, 11),
      x: borne(fini(o.x, 0), -COORD_MAX, COORD_MAX), y: borne(fini(o.y, 0), -COORD_MAX, COORD_MAX),
      w: borne(fini(o.w, 64), JETON_W_MIN, JETON_W_MAX), angle: typeof o.angle === 'number' && Number.isFinite(o.angle) ? ((o.angle % 360) + 360) % 360 : null, z: borne(fini(o.z, 0), -1_000_000, 1_000_000), ...(o.visible === true ? { visible: true } : {}),
    }); // jeton propre
  }
  return res; // liste propre
}

// Montre ou cache un jeton sur l'écran joueur.
export function basculerVisible(jetons: readonly ObjetJeton[], id: string): ObjetJeton[] {
  return jetons.map((j) => { if (j.id !== id) return j; const { visible, ...reste } = j; return visible ? reste : { ...reste, visible: true }; }); // inverse
}
