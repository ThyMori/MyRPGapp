// Pions de la table de jeu : créer, personnaliser, retrouver. Fonctions pures (sans DOM ni stockage), testées.
import { COORD_MAX, MAX_ETIQUETTE, MAX_NOM_PIN, MAX_PIONS, PION_COULEURS, PION_FORMES, nouvelId, type CouleurPion, type ObjetTable, type Pion } from './model'; // modèle
import { zMax } from './objets'; // empilement

export const PION_TAILLE = 56; // côté d'un pion neuf (unités du canevas)
export const PION_MIN = 28; // plus petit, on ne le retrouve plus
export const PION_MAX = 200; // plus grand, ce n'est plus un pion

// Initiale d'un nom (première lettre ou chiffre, en majuscule) ; vide si le nom n'en a pas.
export function initiale(nom: string): string {
  const m = Array.from(nom.trim()).find((c) => /[\p{L}\p{N}]/u.test(c)); // premier caractère utile
  return m ? m.toLocaleUpperCase('fr') : ''; // en majuscule
}

// Étiquette nettoyée : 1 à 3 caractères visibles, sans espace aux bords.
export function etiquetteSure(t: string): string {
  return Array.from(t.trim()).slice(0, MAX_ETIQUETTE).join(''); // coupée sur des caractères entiers
}

// Étiquette du prochain pion sans nom : le plus petit numéro non utilisé (1, 2, 3…), pour distinguer des pions identiques.
export function prochainNumero(objets: ObjetTable[]): string {
  const pris = new Set(objets.filter((o): o is Pion => o.type === 'pion').map((p) => p.etiquette)); // étiquettes déjà prises
  let n = 1;
  while (pris.has(String(n))) n++; // premier libre
  return String(n);
}

// Couleur du prochain pion : on tourne dans la palette pour que les pions voisins se distinguent.
export function prochaineCouleur(objets: ObjetTable[]): CouleurPion {
  const n = objets.filter((o) => o.type === 'pion').length; // pions déjà posés
  return PION_COULEURS[n % PION_COULEURS.length]; // suivante
}

// Un pion neuf centré sur (cx, cy), au-dessus de tout. Null si la table a déjà trop de pions.
export function creerPion(objets: ObjetTable[], cx: number, cy: number, reglages: Partial<Pick<Pion, 'couleur' | 'forme' | 'etiquette' | 'nom' | 'lien'>> = {}, id: string = nouvelId()): Pion | null {
  if (objets.filter((o) => o.type === 'pion').length >= MAX_PIONS) return null; // plafond
  const borne = (v: number) => Math.round(Math.min(COORD_MAX, Math.max(-COORD_MAX, v))); // reste dans le carré permis
  return {
    id, type: 'pion', // identité
    x: borne(cx - PION_TAILLE / 2), y: borne(cy - PION_TAILLE / 2), // centré sur le point
    w: PION_TAILLE, h: PION_TAILLE, z: zMax(objets) + 1, // carré, dessus
    couleur: reglages.couleur && PION_COULEURS.includes(reglages.couleur) ? reglages.couleur : prochaineCouleur(objets), // couleur
    forme: reglages.forme && PION_FORMES.includes(reglages.forme) ? reglages.forme : 'rond', // forme
    etiquette: etiquetteSure(reglages.etiquette ?? prochainNumero(objets)), // étiquette
    nom: (reglages.nom ?? '').trim().slice(0, MAX_NOM_PIN), // nom
    ...(reglages.lien ? { lien: reglages.lien } : {}), // fiche liée
  };
}

// Change un pion (les autres objets sont rendus tels quels). L'étiquette et le nom sont nettoyés, la taille reste carrée et bornée.
export function modifierPion(objets: ObjetTable[], id: string, ch: Partial<Pick<Pion, 'couleur' | 'forme' | 'etiquette' | 'nom'>> & { lien?: Pion['lien'] | null; taille?: number }): ObjetTable[] {
  return objets.map((o) => {
    if (o.id !== id || o.type !== 'pion') return o; // pas le bon objet
    const suite: Pion = { ...o }; // copie
    if (ch.couleur && PION_COULEURS.includes(ch.couleur)) suite.couleur = ch.couleur; // couleur connue
    if (ch.forme && PION_FORMES.includes(ch.forme)) suite.forme = ch.forme; // forme connue
    if (ch.etiquette !== undefined) suite.etiquette = etiquetteSure(ch.etiquette); // étiquette
    if (ch.nom !== undefined) suite.nom = ch.nom.trim().slice(0, MAX_NOM_PIN); // nom
    if (ch.lien === null) delete suite.lien; // lien retiré
    else if (ch.lien) suite.lien = ch.lien; // lien posé
    if (ch.taille !== undefined && Number.isFinite(ch.taille)) { const t = Math.min(PION_MAX, Math.max(PION_MIN, ch.taille)); suite.w = t; suite.h = t; } // taille carrée bornée
    return suite;
  });
}

// Taille d'un pion après qu'on a tiré son coin de (dw, dh) : il reste carré (on suit le plus grand des deux gestes).
export function tailleApresTirage(p: Pion, dw: number, dh: number): number {
  const d = Math.abs(dw) >= Math.abs(dh) ? dw : dh; // le geste dominant
  return Math.min(PION_MAX, Math.max(PION_MIN, p.w + d)); // borné
}

// Les pions d'une table.
export function pionsDe(objets: ObjetTable[]): Pion[] {
  return objets.filter((o): o is Pion => o.type === 'pion'); // seulement les pions
}
