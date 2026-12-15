// Remise en ordre des tables lues dans le stockage ou dans un fichier : tout ce qui est abîmé est complété, rien n'est jamais jeté sans raison.
import { COORD_MAX, COULEURS, MAX_NOM, MAX_OBJETS, MAX_TABLES, MAX_TEXTE, TYPES_CONNUS, nouvelId, vueDepart, type CouleurNote, type ObjetTable, type TableJeu, type Vue } from './model'; // modèle
import { TAILLE_MAX, TAILLE_MIN, NOTE_H, NOTE_W } from './objets'; // tailles
import { borner } from './vue'; // vue bornée

// Un nombre fini borné, sinon le repli.
function nombre(v: unknown, min: number, max: number, repli: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : repli; // nombre sûr
}

// Texte limité en longueur.
function texte(v: unknown, max: number): string {
  return typeof v === 'string' ? v.slice(0, max) : ''; // texte ou vide
}

// Remet un objet en ordre (null si ce n'est pas un objet).
export function sanitizeObjet(raw: unknown): ObjetTable | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null; // pas un objet
  const o = raw as Record<string, unknown>; // objet lu
  const base = {
    id: typeof o.id === 'string' && o.id ? o.id.slice(0, 80) : nouvelId(), // identifiant (neuf si absent)
    x: nombre(o.x, -COORD_MAX, COORD_MAX, 0), // place
    y: nombre(o.y, -COORD_MAX, COORD_MAX, 0), // place
    w: nombre(o.w, TAILLE_MIN.w, TAILLE_MAX, NOTE_W), // largeur
    h: nombre(o.h, TAILLE_MIN.h, TAILLE_MAX, NOTE_H), // hauteur
    z: nombre(o.z, 0, 1_000_000_000, 0), // rang
  };
  if (o.type === 'sticky') {
    const couleur = COULEURS.includes(o.couleur as CouleurNote) ? (o.couleur as CouleurNote) : 'jaune'; // couleur connue
    return { ...base, type: 'sticky', texte: texte(o.texte, MAX_TEXTE), couleur }; // note
  }
  if ((TYPES_CONNUS as readonly unknown[]).includes(o.type)) return null; // type connu mais non géré ici : ne devrait pas arriver
  // Type inconnu (fichier plus récent) : on garde tous les champs. Un objet déjà mis à part garde son vrai type.
  const dejaMisAPart = o.type === 'inconnu' && typeof o.typeOrigine === 'string'; // relu après une sauvegarde
  const typeOrigine = dejaMisAPart ? (o.typeOrigine as string) : texte(o.type, 40) || 'inconnu'; // vrai type
  const donnees: Record<string, unknown> = dejaMisAPart && typeof o.donnees === 'object' && o.donnees !== null && !Array.isArray(o.donnees) ? { ...(o.donnees as Record<string, unknown>) } : { ...o }; // champs propres au type
  for (const k of ['id', 'x', 'y', 'w', 'h', 'z', 'type'] as const) delete donnees[k]; // la base est déjà à part
  return { ...base, type: 'inconnu', typeOrigine: typeOrigine.slice(0, 40), donnees }; // objet conservé
}

// Remet une vue en ordre.
export function sanitizeVue(raw: unknown): Vue {
  if (typeof raw !== 'object' || raw === null) return vueDepart(); // pas de vue
  const v = raw as Record<string, unknown>; // vue lue
  const d = vueDepart(); // valeurs de repli
  return borner({ tx: nombre(v.tx, -1e12, 1e12, d.tx), ty: nombre(v.ty, -1e12, 1e12, d.ty), zoom: nombre(v.zoom, 0, 1e6, d.zoom) }); // vue sûre
}

// Remet une table en ordre (null si ce n'est pas une table).
export function sanitizeTable(raw: unknown, maintenant: number = Date.now()): TableJeu | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null; // pas un objet
  const o = raw as Record<string, unknown>; // table lue
  const objets: ObjetTable[] = []; // objets valides
  const vus = new Set<string>(); // identifiants déjà pris
  for (const r of (Array.isArray(o.objets) ? o.objets : []).slice(0, MAX_OBJETS)) {
    const obj = sanitizeObjet(r); // remise en ordre
    if (!obj) continue; // abîmé
    if (vus.has(obj.id)) obj.id = nouvelId(); // doublon : nouvel identifiant
    vus.add(obj.id); // pris
    objets.push(obj); // gardé
  }
  const cree = nombre(o.creeLe, 0, 1e15, maintenant); // création
  return {
    id: typeof o.id === 'string' && o.id ? o.id.slice(0, 80) : nouvelId(), // identifiant
    nom: texte(o.nom, MAX_NOM), // nom
    vue: sanitizeVue(o.vue), // vue
    objets, // objets
    creeLe: cree, // création
    modifieLe: nombre(o.modifieLe, 0, 1e15, cree), // modification
  };
}

// Remet la liste des tables en ordre (liste vide si le stockage est illisible ; identifiants uniques).
export function sanitizeTables(raw: unknown, maintenant: number = Date.now()): TableJeu[] {
  if (!Array.isArray(raw)) return []; // pas une liste
  const tables: TableJeu[] = []; // tables valides
  const vus = new Set<string>(); // identifiants déjà pris
  for (const r of raw.slice(0, MAX_TABLES)) {
    const t = sanitizeTable(r, maintenant); // remise en ordre
    if (!t) continue; // abîmée
    if (vus.has(t.id)) t.id = nouvelId(); // doublon : nouvel identifiant
    vus.add(t.id); // pris
    tables.push(t); // gardée
  }
  return tables;
}
