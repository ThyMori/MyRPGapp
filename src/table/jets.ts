// Jets de dés posés sur la table : un jet = tous les dés d'un même lancer, avec leur place. Pur, sans DOM, sérialisable.
import { COORD_MAX } from './vue'; // limite des coordonnées du canevas
import { COULEURS, FACES, MATIERES, MAX_DES, TYPES_DE, modifSur, type ModeJet, desPhysiques, valeurAnneau, type CouleurDe, type DeTire, type Matiere, type TypeDe } from './des'; // dés

export const JETS_MAX = 60; // plafond de jets sur la table

// Place d'un dé dans son jet : décalage du centre (unités du canevas) et rotation (degrés).
export interface PoseDe { dx: number; dy: number; rot: number }

// Un jet posé. (x, y) = centre du jet, `taille` = côté d'un dé.
export interface ObjetJet {
  id: string; // identifiant
  type: 'jet'; // genre d'objet
  x: number; // centre horizontal
  y: number; // centre vertical
  taille: number; // taille d'un dé
  matiere: Matiere; // matière
  couleur: CouleurDe; // couleur
  des: DeTire[]; // les dés tirés
  poses: PoseDe[]; // une place par dé PHYSIQUE (le d100 en a deux)
  z: number; // ordre d'empilement
  t: number; // date du lancer (ms)
  modif: number; // modificateur ajouté au total
  mode: ModeJet; // normal, avantage ou désavantage
}

const borne = (n: number, min: number, max: number): number => Math.min(max, Math.max(min, n));
const fini = (n: unknown, repli: number): number => (typeof n === 'number' && Number.isFinite(n) ? n : repli);

// Éparpille n dés autour de (0, 0) sans qu'ils se chevauchent : une grille un peu désordonnée, centrée.
export function placerDes(n: number, taille: number, rng: () => number): PoseDe[] {
  const cols = Math.max(1, Math.ceil(Math.sqrt(n * 1.3))); // colonnes
  const lignes = Math.ceil(n / cols); // lignes
  const pas = taille * 1.3; // écart entre centres
  const poses: PoseDe[] = [];
  for (let i = 0; i < n; i++) {
    const c = i % cols, l = Math.floor(i / cols); // case
    const dansLigne = l === lignes - 1 ? n - l * cols : cols; // dés de cette ligne (la dernière est centrée)
    poses.push({
      dx: (c - (dansLigne - 1) / 2) * pas + (rng() - 0.5) * taille * 0.18,
      dy: (l - (lignes - 1) / 2) * pas + (rng() - 0.5) * taille * 0.18,
      rot: Math.round((rng() - 0.5) * 70), // -35° à 35° : les chiffres restent lisibles
    });
  }
  return poses;
}

// Crée un jet centré sur un point.
export function creerJet(id: string, centre: { x: number; y: number }, taille: number, matiere: Matiere, couleur: CouleurDe, des: DeTire[], z: number, t: number, rng: () => number, modif = 0, mode: ModeJet = 'normal'): ObjetJet {
  const lance = des.slice(0, MAX_DES);
  return { id, type: 'jet', x: borne(centre.x, -COORD_MAX, COORD_MAX), y: borne(centre.y, -COORD_MAX, COORD_MAX), taille, matiere, couleur, des: lance, poses: placerDes(desPhysiques(lance).length, taille, rng), z, t, modif: modifSur(modif), mode };
}

// Pose un jet (refuse au-delà du plafond).
export function poserJet(jets: readonly ObjetJet[], jet: ObjetJet): ObjetJet[] {
  return jets.length >= JETS_MAX ? [...jets] : [...jets, jet];
}

// Efface un jet entier (tous ses dés).
export function retirerJet(jets: readonly ObjetJet[], id: string): ObjetJet[] {
  return jets.filter((j) => j.id !== id);
}

// Un dé lu du stockage, ou null s'il est absurde.
function deSur(brut: unknown): DeTire | null {
  if (typeof brut !== 'object' || brut === null) return null;
  const o = brut as Record<string, unknown>;
  const type = TYPES_DE.find((t) => t === o.type) as TypeDe | undefined;
  if (!type) return null;
  const valeur = Number(o.valeur), face = Number(o.face), ecarte = o.ecarte === true ? { ecarte: true } : {};
  if (type === 'd12a') return Number.isInteger(face) && face >= 1 && face <= 12 ? { type, face, valeur: valeurAnneau(face), ...ecarte } : null;
  const n = FACES[type];
  return Number.isInteger(valeur) && valeur >= 1 && valeur <= n ? { type, valeur, face: valeur, ...ecarte } : null;
}

// Nettoie la liste lue du stockage : jamais d'erreur ; des places manquantes sont refaites (de façon stable).
export function nettoyerJets(brut: unknown): ObjetJet[] {
  if (!Array.isArray(brut)) return [];
  const vus = new Set<string>();
  const res: ObjetJet[] = [];
  for (const x of brut.slice(0, JETS_MAX)) {
    if (typeof x !== 'object' || x === null) continue;
    const o = x as Record<string, unknown>;
    if (o.type !== 'jet' || typeof o.id !== 'string' || o.id === '' || vus.has(o.id)) continue;
    const des = (Array.isArray(o.des) ? o.des : []).slice(0, MAX_DES).map(deSur).filter((d): d is DeTire => d !== null);
    if (des.length === 0) continue; // un jet sans dé n'existe pas
    vus.add(o.id);
    const taille = borne(fini(o.taille, 40), 8, 2000);
    const n = desPhysiques(des).length;
    let graine = 7; for (const c of o.id) graine = (graine * 31 + c.charCodeAt(0)) >>> 0; // hasard stable tiré de l'identifiant
    const rng = (): number => { graine = (graine * 1664525 + 1013904223) >>> 0; return graine / 4294967296; };
    const brutes = Array.isArray(o.poses) ? o.poses : [];
    const poses = brutes.length === n && brutes.every((p) => typeof p === 'object' && p !== null)
      ? brutes.map((p) => { const q = p as Record<string, unknown>; return { dx: borne(fini(q.dx, 0), -COORD_MAX, COORD_MAX), dy: borne(fini(q.dy, 0), -COORD_MAX, COORD_MAX), rot: borne(fini(q.rot, 0), -360, 360) }; })
      : placerDes(n, taille, rng);
    res.push({
      id: o.id, type: 'jet', x: borne(fini(o.x, 0), -COORD_MAX, COORD_MAX), y: borne(fini(o.y, 0), -COORD_MAX, COORD_MAX), taille,
      matiere: MATIERES.find((m) => m.id === o.matiere)?.id ?? 'resine', couleur: COULEURS.find((c) => c.id === o.couleur)?.id ?? 'noir',
      des, poses, z: borne(fini(o.z, 0), -1_000_000, 1_000_000), t: fini(o.t, 0), modif: modifSur(o.modif), mode: o.mode === 'adv' || o.mode === 'dis' ? o.mode : 'normal',
    });
  }
  return res;
}

// Rectangle qui contient tous les dés d'un jet (pour « Tout voir »).
export function rectJet(j: ObjetJet): { x: number; y: number; w: number; h: number } {
  const xs = j.poses.map((p) => p.dx), ys = j.poses.map((p) => p.dy);
  const m = j.taille * 0.6; // un demi-dé et un peu de marge
  const x0 = Math.min(...xs) - m, x1 = Math.max(...xs) + m, y0 = Math.min(...ys) - m, y1 = Math.max(...ys) + m;
  return { x: j.x + x0, y: j.y + y0, w: x1 - x0, h: y1 - y0 };
}
