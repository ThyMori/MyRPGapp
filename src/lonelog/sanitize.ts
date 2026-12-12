// Remise en ordre des carnets lus dans le stockage : un carnet abîmé est complété, jamais perdu.
import { CHAMPS_META, TYPES, metaVide, nouvelId, nouvelleLigne, type Carnet, type Ligne, type LigneType } from './model'; // modèle

export const MAX_CARNETS = 200; // nombre maximal de carnets
export const MAX_LIGNES = 5000; // nombre maximal de lignes par carnet
export const MAX_TEXTE = 20000; // longueur maximale du texte d'une ligne

// Texte sûr, limité en longueur.
function texte(v: unknown, max: number): string {
  return typeof v === 'string' ? v.slice(0, max) : ''; // texte ou vide
}

// Un nombre de date valide, sinon le repli.
function date(v: unknown, repli: number): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : repli; // horodatage
}

// Remet une ligne en ordre (null si ce n'est pas une ligne).
function ligne(raw: unknown): Ligne | null {
  if (typeof raw !== 'object' || raw === null) return null; // pas un objet
  const o = raw as Record<string, unknown>; // objet lu
  const type = TYPES.some((t) => t.id === o.type) ? (o.type as LigneType) : 'prose'; // type inconnu : narration
  const l = nouvelleLigne(type, texte(o.texte, MAX_TEXTE), texte(o.etiq, 20)); // ligne
  if (typeof o.id === 'string' && o.id) l.id = o.id.slice(0, 80); // garde l'identifiant
  if (type === 'session') {
    l.date = texte(o.date, 40); // date
    l.duree = texte(o.duree, 40); // durée
    l.objectifs = texte(o.objectifs, 2000); // objectifs
  }
  return l;
}

// Remet un carnet en ordre (null si ce n'est pas un carnet).
export function sanitizeCarnet(raw: unknown, maintenant = Date.now()): Carnet | null {
  if (typeof raw !== 'object' || raw === null) return null; // pas un objet
  const o = raw as Record<string, unknown>; // objet lu
  const meta = metaVide(); // fiche vide
  const lus = (typeof o.meta === 'object' && o.meta !== null ? o.meta : {}) as Record<string, unknown>; // fiche lue
  for (const k of CHAMPS_META) meta[k] = texte(lus[k], 2000); // chaque champ borné
  const lignes = (Array.isArray(o.lignes) ? o.lignes : []).slice(0, MAX_LIGNES).map(ligne).filter((l): l is Ligne => l !== null); // lignes valides
  const cree = date(o.creeLe, maintenant); // création
  return { id: typeof o.id === 'string' && o.id ? o.id.slice(0, 80) : nouvelId(), titre: texte(o.titre, 200), meta, lignes, creeLe: cree, modifieLe: date(o.modifieLe, cree) };
}

// Remet la liste des carnets en ordre.
export function sanitizeCarnets(raw: unknown): Carnet[] {
  if (!Array.isArray(raw)) return []; // pas une liste
  const vus = new Set<string>(); // identifiants déjà pris
  const sortie: Carnet[] = []; // carnets valides
  for (const r of raw.slice(0, MAX_CARNETS)) {
    const c = sanitizeCarnet(r); // carnet remis en ordre
    if (!c) continue; // abandonné
    if (vus.has(c.id)) c.id = nouvelId(); // identifiant en double : un nouveau
    vus.add(c.id); // pris
    sortie.push(c);
  }
  return sortie;
}
