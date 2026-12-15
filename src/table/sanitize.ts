// Remise en ordre des tables lues dans le stockage ou dans un fichier : tout ce qui est abîmé est complété, rien n'est jamais jeté sans raison.
import { MAX_ETIQUETTE, PION_COULEURS, PION_FORMES, type CouleurPion, type FormePion, COORD_MAX, COULEURS, GENRES_FICHE, JEUX_FICHE, MAX_CARTES, MAX_LIGNES_FICHE, MAX_LIGNE_FICHE, MAX_LIGNES_PIECE, MAX_LIGNE_PIECE, SOURCES_PIECE, type SourcePiece, MAX_NOM, MAX_NOM_PIN, MAX_NOTE_PIN, MAX_OBJETS, MAX_PIONS, MAX_PINS, MAX_TABLES, MAX_TEXTE, PIN_COULEURS, TYPES_CONNUS, nouvelId, vueDepart, type CouleurNote, type CouleurPin, type GenreFiche, type JeuFiche, type ObjetTable, type Pin, type TableJeu, type Vue } from './model'; // modèle
import { largeurCarte, ratioSur } from './cartes'; // proportions des cartes
import { PION_MAX, PION_MIN, PION_TAILLE } from './pions'; // taille des pions
import { sanitizeGrille } from './grille'; // grille d'hexagones
import { sanitizeTraits } from './encre'; // encre
import { fondSur } from './fond'; // fond de la table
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

// Remet les pins d'une carte en ordre (identifiants uniques, places dans l'image, textes limités).
function sanitizePins(raw: unknown): Pin[] {
  if (!Array.isArray(raw)) return []; // pas de liste
  const pins: Pin[] = []; // pins valides
  const vus = new Set<string>(); // identifiants déjà pris
  for (const r of raw.slice(0, MAX_PINS)) {
    if (typeof r !== 'object' || r === null || Array.isArray(r)) continue; // abîmé
    const p = r as Record<string, unknown>; // pin lu
    let id = typeof p.id === 'string' && p.id ? p.id.slice(0, 80) : nouvelId(); // identifiant
    if (vus.has(id)) id = nouvelId(); // doublon : nouvel identifiant
    vus.add(id); // pris
    pins.push({
      id, // identifiant
      x: nombre(p.x, 0, 1, 0.5), // place relative
      y: nombre(p.y, 0, 1, 0.5), // idem
      nom: texte(p.nom, MAX_NOM_PIN), // nom
      note: texte(p.note, MAX_NOTE_PIN), // note
      couleur: PIN_COULEURS.includes(p.couleur as CouleurPin) ? (p.couleur as CouleurPin) : 'rouge', // couleur connue
    });
  }
  return pins;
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
  if (o.type === 'carte') {
    const ratio = ratioSur(typeof o.ratio === 'number' ? o.ratio : 1); // proportions
    const w = largeurCarte(nombre(o.w, 0, 1e9, 640), ratio); // largeur bornée
    return { ...base, w, h: w / ratio, type: 'carte', imageId: typeof o.imageId === 'string' ? o.imageId.slice(0, 80) : '', nom: texte(o.nom, MAX_NOM_PIN), ratio, pins: sanitizePins(o.pins), ...(o.grille !== undefined ? { grille: sanitizeGrille(o.grille) } : {}), ...(sanitizeTraits(o.encre).length ? { encre: sanitizeTraits(o.encre) } : {}) }; // carte (la hauteur suit les proportions)
  }
  if (o.type === 'ecriture') return { ...base, type: 'ecriture', traits: sanitizeTraits(o.traits) }; // bloc d'écriture
  if (o.type === 'pion') {
    const taille = nombre(o.w, PION_MIN, PION_MAX, PION_TAILLE); // un pion est carré
    const lien = typeof o.lien === 'object' && o.lien !== null && !Array.isArray(o.lien) ? (o.lien as Record<string, unknown>) : null; // lien lu
    const jeu = lien && JEUX_FICHE.includes(lien.jeu as JeuFiche) ? (lien.jeu as JeuFiche) : null; // jeu connu
    const persoId = lien && typeof lien.persoId === 'string' ? lien.persoId.slice(0, 80) : ''; // fiche liée
    return { ...base, w: taille, h: taille, type: 'pion', couleur: PION_COULEURS.includes(o.couleur as CouleurPion) ? (o.couleur as CouleurPion) : 'rouge', forme: PION_FORMES.includes(o.forme as FormePion) ? (o.forme as FormePion) : 'rond', etiquette: Array.from(texte(o.etiquette, 20)).slice(0, MAX_ETIQUETTE).join(''), nom: texte(o.nom, MAX_NOM_PIN), ...(jeu && persoId ? { lien: { jeu, persoId } } : {}) }; // pion
  }
  if (o.type === 'fiche') {
    const jeu = JEUX_FICHE.includes(o.jeu as JeuFiche) ? (o.jeu as JeuFiche) : null; // jeu connu
    const persoId = typeof o.persoId === 'string' ? o.persoId.slice(0, 80) : ''; // fiche complète
    if (!jeu || !persoId) return null; // sans lien, la fiche ne sert à rien
    const lignes = (Array.isArray(o.lignes) ? o.lignes : []).filter((l): l is string => typeof l === 'string').slice(0, MAX_LIGNES_FICHE).map((l) => l.slice(0, MAX_LIGNE_FICHE)); // résumé
    return { ...base, type: 'fiche', jeu, genre: GENRES_FICHE.includes(o.genre as GenreFiche) ? (o.genre as GenreFiche) : 'pj', persoId, nom: texte(o.nom, MAX_NOM_PIN), lignes }; // fiche
  }
  if (o.type === 'piece') {
    const source = SOURCES_PIECE.includes(o.source as SourcePiece) ? (o.source as SourcePiece) : null; // source connue
    const refId = typeof o.refId === 'string' ? o.refId.slice(0, 80) : ''; // original
    if (!source || !refId) return null; // sans lien, la page ne sert à rien
    const lignes = (Array.isArray(o.lignes) ? o.lignes : []).filter((l): l is string => typeof l === 'string').slice(0, MAX_LIGNES_PIECE).map((l) => l.slice(0, MAX_LIGNE_PIECE)); // extrait
    return { ...base, type: 'piece', source, refId, nom: texte(o.nom, MAX_NOM_PIN), lignes }; // page du classeur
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
  let pions = 0; // pions gardés
  let cartes = 0; // cartes gardées
  for (const r of (Array.isArray(o.objets) ? o.objets : []).slice(0, MAX_OBJETS)) {
    const obj = sanitizeObjet(r); // remise en ordre
    if (!obj) continue; // abîmé
    if (obj.type === 'carte' && ++cartes > MAX_CARTES) continue;
    if (obj.type === 'pion' && ++pions > MAX_PIONS) continue; // trop de pions
    if (vus.has(obj.id)) obj.id = nouvelId(); // doublon : nouvel identifiant
    vus.add(obj.id); // pris
    objets.push(obj); // gardé
  }
  const cree = nombre(o.creeLe, 0, 1e15, maintenant); // création
  return {
    id: typeof o.id === 'string' && o.id ? o.id.slice(0, 80) : nouvelId(), // identifiant
    nom: texte(o.nom, MAX_NOM), // nom
    vue: sanitizeVue(o.vue), // vue
    ...(o.fond !== undefined ? { fond: fondSur(o.fond) } : {}), // fond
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
