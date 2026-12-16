// Bibliothèque de cartes : des dossiers (sous-catégories) et des cartes (image ou page de PDF). Pur, sans DOM : sérialisable, séparé de l'affichage.

import { nettoyerGrille, type GrilleCarte } from './grilleCarte'; // grille d'hexagones

export const VERSION_CARTES = 1; // à monter si la forme change
export const NOM_MAX = 80; // longueur maximale d'un nom
export const DOSSIERS_MAX = 500; // garde-fous
export const CARTES_MAX = 2000;

// Un dossier ; `parent` = null à la racine.
export interface Dossier {
  id: string; // identifiant
  nom: string; // nom affiché
  parent: string | null; // dossier qui le contient
}

// Une carte : le fichier lui-même est dans la banque d'images (`imageId`).
export interface Carte {
  id: string; // identifiant
  nom: string; // nom affiché
  dossier: string | null; // dossier qui la contient (null = racine)
  imageId: string; // image dans la banque (la miniature est `imageId + MINI`)
  w: number; // largeur de l'image en pixels
  h: number; // hauteur de l'image en pixels
  source: 'image' | 'pdf'; // d'où elle vient
  grille?: GrilleCarte; // grille d'hexagones et échelle (absente = jamais réglée)
}

export const MINI = '.mini'; // suffixe de la miniature dans la banque

// Toute la bibliothèque.
export interface Bibliotheque {
  version: number; // version du format
  dossiers: Dossier[]; // tous les dossiers
  cartes: Carte[]; // toutes les cartes
}

// Une bibliothèque vide.
export function bibliothequeVide(): Bibliotheque {
  return { version: VERSION_CARTES, dossiers: [], cartes: [] }; // rien
}

// Nom sûr : espaces rognés, longueur bornée, jamais vide (repli donné).
export function nomSur(nom: unknown, repli: string): string {
  const n = typeof nom === 'string' ? nom.replace(/\s+/g, ' ').trim().slice(0, NOM_MAX) : ''; // nettoyé
  return n === '' ? repli : n; // vide : repli
}

// Nom d'un fichier sans son extension (« donjon.png » → « donjon »).
export function nomSansExtension(fichier: string): string {
  return nomSur(fichier.replace(/\.[A-Za-z0-9]{1,5}$/, ''), 'Carte'); // extension retirée
}

// Nettoie une bibliothèque lue du stockage : jamais d'erreur, jamais de dossier orphelin ni de cycle.
export function nettoyerBibliotheque(brut: unknown): Bibliotheque {
  const b = bibliothequeVide(); // résultat
  if (typeof brut !== 'object' || brut === null) return b; // rien d'exploitable
  const o = brut as Record<string, unknown>; // lecture champ par champ
  const ids = new Set<string>(); // identifiants déjà pris
  const liste = Array.isArray(o.dossiers) ? o.dossiers : []; // dossiers bruts
  for (const x of liste.slice(0, DOSSIERS_MAX)) {
    if (typeof x !== 'object' || x === null) continue; // pas un objet
    const d = x as Record<string, unknown>; // champs
    if (typeof d.id !== 'string' || d.id === '' || ids.has(d.id)) continue; // identifiant invalide ou doublon
    ids.add(d.id); // pris
    b.dossiers.push({ id: d.id, nom: nomSur(d.nom, 'Dossier'), parent: typeof d.parent === 'string' ? d.parent : null }); // dossier
  }
  const connus = new Set(b.dossiers.map((d) => d.id)); // dossiers existants
  for (const d of b.dossiers) if (d.parent !== null && (!connus.has(d.parent) || d.parent === d.id)) d.parent = null; // parent inconnu : racine
  for (const d of b.dossiers) { // coupe les cycles
    const vus = new Set<string>([d.id]); // chemin parcouru
    let p = d.parent; // en remontant
    while (p !== null) {
      if (vus.has(p)) { d.parent = null; break; } // cycle : on remonte à la racine
      vus.add(p); // vu
      p = b.dossiers.find((e) => e.id === p)?.parent ?? null; // parent suivant
    }
  }
  const cartes = Array.isArray(o.cartes) ? o.cartes : []; // cartes brutes
  const idsCartes = new Set<string>(); // identifiants pris
  for (const x of cartes.slice(0, CARTES_MAX)) {
    if (typeof x !== 'object' || x === null) continue; // pas un objet
    const c = x as Record<string, unknown>; // champs
    if (typeof c.id !== 'string' || c.id === '' || idsCartes.has(c.id)) continue; // identifiant invalide ou doublon
    if (typeof c.imageId !== 'string' || c.imageId === '') continue; // sans image : inutilisable
    idsCartes.add(c.id); // pris
    const dossier = typeof c.dossier === 'string' && connus.has(c.dossier) ? c.dossier : null; // dossier connu ou racine
    const dim = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : 1); // dimension sûre
    b.cartes.push({ id: c.id, nom: nomSur(c.nom, 'Carte'), dossier, imageId: c.imageId, w: dim(c.w), h: dim(c.h), source: c.source === 'pdf' ? 'pdf' : 'image', ...(c.grille !== undefined ? { grille: nettoyerGrille(c.grille) } : {}) }); // carte
  }
  return b; // propre
}

// Les sous-dossiers directs d'un dossier (null = racine), triés par nom.
export function dossiersDe(b: Bibliotheque, parent: string | null): Dossier[] {
  return b.dossiers.filter((d) => d.parent === parent).sort((x, y) => x.nom.localeCompare(y.nom, 'fr', { numeric: true })); // triés
}

// Les cartes directes d'un dossier (null = racine), triées par nom.
export function cartesDe(b: Bibliotheque, dossier: string | null): Carte[] {
  return b.cartes.filter((c) => c.dossier === dossier).sort((x, y) => x.nom.localeCompare(y.nom, 'fr', { numeric: true })); // triées
}

// Tous les descendants d'un dossier (lui compris).
export function descendants(b: Bibliotheque, id: string): Set<string> {
  const res = new Set<string>([id]); // le dossier lui-même
  let ajoute = true; // on continue tant qu'on trouve des enfants
  while (ajoute) {
    ajoute = false; // pas encore
    for (const d of b.dossiers) if (d.parent !== null && res.has(d.parent) && !res.has(d.id)) { res.add(d.id); ajoute = true; } // enfant trouvé
  }
  return res; // ensemble
}

// Le chemin d'un dossier : « Campagne › Donjons ».
export function chemin(b: Bibliotheque, id: string | null): string {
  const noms: string[] = []; // noms de bas en haut
  let p = id; // dossier courant
  let garde = 0; // filet contre un cycle
  while (p !== null && garde++ < 100) {
    const d = b.dossiers.find((e) => e.id === p); // le dossier
    if (!d) break; // inconnu
    noms.unshift(d.nom); // en tête
    p = d.parent; // plus haut
  }
  return noms.length === 0 ? 'Racine' : noms.join(' › '); // texte
}

// Ajoute un dossier. Rend la nouvelle bibliothèque et l'identifiant (la bibliothèque donnée n'est jamais modifiée).
export function ajouterDossier(b: Bibliotheque, id: string, nom: string, parent: string | null): Bibliotheque {
  if (b.dossiers.length >= DOSSIERS_MAX) return b; // plafond
  const p = parent !== null && b.dossiers.some((d) => d.id === parent) ? parent : null; // parent connu ou racine
  return { ...b, dossiers: [...b.dossiers, { id, nom: nomSur(nom, 'Dossier'), parent: p }] }; // ajouté
}

// Renomme un dossier.
export function renommerDossier(b: Bibliotheque, id: string, nom: string): Bibliotheque {
  return { ...b, dossiers: b.dossiers.map((d) => (d.id === id ? { ...d, nom: nomSur(nom, d.nom) } : d)) }; // renommé
}

// Déplace un dossier (jamais dans lui-même ni dans un de ses descendants).
export function deplacerDossier(b: Bibliotheque, id: string, parent: string | null): Bibliotheque {
  if (parent !== null && (descendants(b, id).has(parent) || !b.dossiers.some((d) => d.id === parent))) return b; // refusé
  return { ...b, dossiers: b.dossiers.map((d) => (d.id === id ? { ...d, parent } : d)) }; // déplacé
}

// Supprime un dossier avec tout son contenu. Rend la bibliothèque et les identifiants d'images à effacer de la banque.
export function supprimerDossier(b: Bibliotheque, id: string): { bib: Bibliotheque; images: string[] } {
  const ids = descendants(b, id); // dossiers supprimés
  const perdues = b.cartes.filter((c) => c.dossier !== null && ids.has(c.dossier)); // cartes qui partent avec
  return {
    bib: { ...b, dossiers: b.dossiers.filter((d) => !ids.has(d.id)), cartes: b.cartes.filter((c) => !perdues.includes(c)) }, // reste
    images: imagesLibres(b, perdues), // images devenues inutiles
  };
}

// Ajoute une carte.
export function ajouterCarte(b: Bibliotheque, carte: Carte): Bibliotheque {
  if (b.cartes.length >= CARTES_MAX) return b; // plafond
  const dossier = carte.dossier !== null && b.dossiers.some((d) => d.id === carte.dossier) ? carte.dossier : null; // dossier connu
  return { ...b, cartes: [...b.cartes, { ...carte, nom: nomSur(carte.nom, 'Carte'), dossier }] }; // ajoutée
}

// Renomme une carte.
export function renommerCarte(b: Bibliotheque, id: string, nom: string): Bibliotheque {
  return { ...b, cartes: b.cartes.map((c) => (c.id === id ? { ...c, nom: nomSur(nom, c.nom) } : c)) }; // renommée
}

// Enregistre la grille d'une carte.
export function reglerGrilleCarte(b: Bibliotheque, id: string, grille: GrilleCarte): Bibliotheque {
  return { ...b, cartes: b.cartes.map((c) => (c.id === id ? { ...c, grille: nettoyerGrille(grille) } : c)) }; // grille enregistrée
}

// Déplace une carte dans un dossier (null = racine).
export function deplacerCarte(b: Bibliotheque, id: string, dossier: string | null): Bibliotheque {
  if (dossier !== null && !b.dossiers.some((d) => d.id === dossier)) return b; // dossier inconnu
  return { ...b, cartes: b.cartes.map((c) => (c.id === id ? { ...c, dossier } : c)) }; // déplacée
}

// Supprime une carte. Rend aussi les images à effacer de la banque (aucune autre carte ne les utilise).
export function supprimerCarte(b: Bibliotheque, id: string): { bib: Bibliotheque; images: string[] } {
  const c = b.cartes.find((x) => x.id === id); // la carte
  if (!c) return { bib: b, images: [] }; // inconnue
  return { bib: { ...b, cartes: b.cartes.filter((x) => x.id !== id) }, images: imagesLibres(b, [c]) }; // reste
}

// Les images (et miniatures) de ces cartes qu'aucune AUTRE carte n'utilise.
function imagesLibres(b: Bibliotheque, retirees: Carte[]): string[] {
  const reste = new Set(b.cartes.filter((c) => !retirees.includes(c)).map((c) => c.imageId)); // images encore utilisées
  const libres = new Set<string>(); // à effacer
  for (const c of retirees) if (!reste.has(c.imageId)) { libres.add(c.imageId); libres.add(c.imageId + MINI); } // image et miniature
  return [...libres]; // liste
}
