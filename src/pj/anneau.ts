// Fiche de personnage de L'Anneau Unique : données sérialisables (sans DOM), nettoyage à la lecture et liste des fiches.
import { teinteSuivante } from './couleurs'; // couleur des personnages
import type { Genre } from './genre'; // genre du personnage
import { COMBAT, COMPETENCES, culturePar, type Attr } from './anneauDonnees'; // listes de compétences

export const NOM_MAX = 60; // longueur max d'un nom
export const MAX_FICHES = 200; // nombre max de fiches

export interface Arme { nom: string; degats: string; blessure: string; charge: string; notes: string } // une ligne de l'attirail de guerre
export interface Competence { rang: number; favorite: boolean } // rang 0 à 6

export interface FicheAnneau {
  id: string; nom: string; // identité
  genre?: Genre; // genre du personnage : accorde vocation, culture, particularités et défauts (absent = masculin)
  teinte?: number | null; // couleur propre au personnage (0 à 359), choisie à la création
  dossier?: string | null; // dossier du menu PJ qui la contient (absent ou null = racine)
  culture: string; avantage: string; vocation: string; // en-tête gauche
  age: string; niveauVie: string; tresor: number; garant: string; voieOmbre: string; // en-tête milieu
  particularites: string; defauts: string; // en-tête droite
  attributs: Record<Attr, number>; srAjust: Record<Attr, number>; // valeurs d'attribut ; ajustement du SR (Habileté : −1)
  enduranceMax: number; espoirMax: number; parade: number; // valeurs dérivées (modifiables)
  competences: Record<string, Competence>; // 18 compétences communes
  combat: Record<string, number>; // 4 compétences de combat
  recompenses: string; vertus: string; vaillance: number; sagesse: number; // récompenses et vertus (texte) et leurs rangs
  pointsAventure: number; pointsProgression: number; pointsCommunaute: number; // points
  enduranceActuelle: number; espoirActuel: number; ombre: number; fatigue: number; sequelles: string; // suivi de jeu
  epuise: boolean; melancolique: boolean; blesse: boolean; blessure: string; // états
  equipement: string; // équipement de voyage (paquetage et objets utiles)
  notes: string; // zone du portrait : notes libres
  chargeManuelle: string; // charge saisie à la main (vide = calculée)
  armes: Arme[]; // attirail de guerre (5 lignes)
  armure: { nom: string; protection: string; charge: string }; casque: { nom: string; protection: string; charge: string }; bouclier: { nom: string; parade: string; charge: string }; // protections
  cree: number; modifie: number; // dates (ms)
}

export const LIGNES_ARMES = 5; // lignes d'armes sur la fiche
const vide = (): Arme => ({ nom: '', degats: '', blessure: '', charge: '', notes: '' }); // une ligne d'arme vide

// Texte sûr (coupé).
export function txt(v: unknown, max = 200, defaut = ''): string {
  return typeof v === 'string' ? v.slice(0, max) : defaut; // texte ou valeur par défaut
}
// Nombre entier borné.
export function ent(v: unknown, min: number, max: number, defaut: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : defaut; // nombre ou défaut
  return Math.min(max, Math.max(min, n)); // borné
}

// Une fiche vierge.
export function ficheVierge(id: string, nom: string, maintenant: number): FicheAnneau {
  const competences: Record<string, Competence> = {}; // compétences à zéro
  for (const c of COMPETENCES) competences[c.id] = { rang: 0, favorite: false };
  const combat: Record<string, number> = {}; // combat à zéro
  for (const c of COMBAT) combat[c.id] = 0;
  return {
    id, nom, dossier: null, teinte: null, genre: 'm', culture: '', avantage: '', vocation: '', age: '', niveauVie: '', tresor: 0, garant: '', voieOmbre: '', particularites: '', defauts: '',
    attributs: { corps: 0, coeur: 0, esprit: 0 }, srAjust: { corps: 0, coeur: 0, esprit: 0 }, enduranceMax: 0, espoirMax: 0, parade: 0,
    competences, combat, recompenses: '', vertus: '', vaillance: 1, sagesse: 1, pointsAventure: 0, pointsProgression: 0, pointsCommunaute: 0,
    enduranceActuelle: 0, espoirActuel: 0, ombre: 0, fatigue: 0, sequelles: '', epuise: false, melancolique: false, blesse: false, blessure: '',
    equipement: '', notes: '', chargeManuelle: '', armes: Array.from({ length: LIGNES_ARMES }, (_, i) => (i === 0 ? { nom: 'Mains nues', degats: '1', blessure: '–', charge: '0', notes: 'Armes improvisées' } : vide())), armure: { nom: '', protection: '', charge: '' }, casque: { nom: '', protection: '', charge: '' }, bouclier: { nom: '', parade: '', charge: '' },
    cree: maintenant, modifie: maintenant,
  };
}

// Nettoie une fiche lue du stockage ou d'un fichier : rend null si ce n'est pas une fiche.
export function nettoyerFiche(brut: unknown): FicheAnneau | null {
  if (typeof brut !== 'object' || brut === null) return null; // pas un objet
  const o = brut as Record<string, unknown>; // lecture libre
  const id = txt(o.id, 80); // identifiant obligatoire
  if (id === '') return null; // sans identifiant : refusée
  const f = ficheVierge(id, txt(o.nom, NOM_MAX, 'Sans nom').trim() || 'Sans nom', ent(o.cree, 0, 8.64e15, 0)); // base saine
  f.modifie = ent(o.modifie, 0, 8.64e15, f.cree); // dernière modification
  f.genre = o.genre === 'f' || o.genre === 'n' ? o.genre : 'm'; // genre (masculin par défaut, anciennes fiches comprises)
  f.teinte = typeof o.teinte === 'number' && Number.isFinite(o.teinte) ? ((Math.round(o.teinte) % 360) + 360) % 360 : null; // couleur
  f.dossier = typeof o.dossier === 'string' && o.dossier !== '' ? o.dossier : null; // dossier (vérifié à la lecture de la liste)
  for (const k of ['culture', 'avantage', 'vocation', 'age', 'niveauVie', 'garant', 'voieOmbre'] as const) f[k] = txt(o[k], 80); // textes courts
  for (const k of ['particularites', 'defauts', 'recompenses', 'vertus', 'sequelles', 'blessure', 'equipement'] as const) f[k] = txt(o[k], 2000);
  f.notes = txt(o.notes, 4000); f.chargeManuelle = txt(o.chargeManuelle, 6); // notes et charge à la main
  const cu = culturePar(f.culture); if (cu) f.culture = cu.nom; // ancien format : identifiant → nom de la culture // textes longs
  f.tresor = ent(o.tresor, 0, 99999, 0); // trésor
  const att = (typeof o.attributs === 'object' && o.attributs !== null ? o.attributs : {}) as Record<string, unknown>; // attributs bruts
  const aj = (typeof o.srAjust === 'object' && o.srAjust !== null ? o.srAjust : {}) as Record<string, unknown>; // ajustements bruts
  for (const a of ['corps', 'coeur', 'esprit'] as const) { f.attributs[a] = ent(att[a], 0, 20, 0); f.srAjust[a] = ent(aj[a], -10, 10, 0); } // bornés
  f.enduranceMax = ent(o.enduranceMax, 0, 200, 0); f.espoirMax = ent(o.espoirMax, 0, 200, 0); f.parade = ent(o.parade, 0, 50, 0); // dérivées
  const comp = (typeof o.competences === 'object' && o.competences !== null ? o.competences : {}) as Record<string, unknown>; // compétences brutes
  for (const c of COMPETENCES) {
    const x = (typeof comp[c.id] === 'object' && comp[c.id] !== null ? comp[c.id] : {}) as Record<string, unknown>; // une compétence
    f.competences[c.id] = { rang: ent(x.rang, 0, 6, 0), favorite: x.favorite === true }; // bornée
  }
  const com = (typeof o.combat === 'object' && o.combat !== null ? o.combat : {}) as Record<string, unknown>; // combat brut
  for (const c of COMBAT) f.combat[c.id] = ent(com[c.id], 0, 6, 0); // rangs
  f.vaillance = ent(o.vaillance, 0, 6, 1); f.sagesse = ent(o.sagesse, 0, 6, 1); // rangs
  f.pointsAventure = ent(o.pointsAventure, 0, 9999, 0); f.pointsProgression = ent(o.pointsProgression, 0, 9999, 0); f.pointsCommunaute = ent(o.pointsCommunaute, 0, 99, 0); // points
  f.enduranceActuelle = ent(o.enduranceActuelle, 0, 200, 0); f.espoirActuel = ent(o.espoirActuel, 0, 200, 0); f.ombre = ent(o.ombre, 0, 99, 0); f.fatigue = ent(o.fatigue, 0, 99, 0); // suivi
  f.epuise = o.epuise === true; f.melancolique = o.melancolique === true; f.blesse = o.blesse === true; // états
  if (Array.isArray(o.armes)) o.armes.slice(0, LIGNES_ARMES).forEach((a: unknown, i) => {
    const x = (typeof a === 'object' && a !== null ? a : {}) as Record<string, unknown>; // une arme brute
    f.armes[i] = { nom: txt(x.nom, 60), degats: txt(x.degats, 12), blessure: txt(x.blessure, 12), charge: txt(x.charge, 12), notes: txt(x.notes, 120) }; // nettoyée
  });
  const pr = (v: unknown, cle: string): Record<string, string> => { const x = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>; return { nom: txt(x.nom, 60), [cle]: txt(x[cle], 12), charge: txt(x.charge, 12) }; }; // une protection
  const ar = pr(o.armure, 'protection'); f.armure = { nom: ar.nom ?? '', protection: ar.protection ?? '', charge: ar.charge ?? '' };
  const ca = pr(o.casque, 'protection'); f.casque = { nom: ca.nom ?? '', protection: ca.protection ?? '', charge: ca.charge ?? '' };
  const bo = pr(o.bouclier, 'parade'); f.bouclier = { nom: bo.nom ?? '', parade: bo.parade ?? '', charge: bo.charge ?? '' };
  return f; // fiche propre
}

export interface DossierPj { id: string; nom: string; parent: string | null } // un dossier du menu PJ
export interface BibliothequePj { fiches: FicheAnneau[]; dossiers: DossierPj[] } // les fiches et dossiers du menu PJ

// Nettoie la liste lue du stockage (jamais de dossier orphelin ni de cycle ; une fiche au dossier inconnu va à la racine).
export function nettoyerPj(brut: unknown): BibliothequePj {
  const o = (typeof brut === 'object' && brut !== null ? brut : {}) as { fiches?: unknown; dossiers?: unknown }; // lecture libre
  const liste = Array.isArray(o.fiches) ? o.fiches : []; // liste brute
  const vus = new Set<string>(); // identifiants déjà pris
  const fiches: FicheAnneau[] = []; // résultat
  for (const x of liste.slice(0, MAX_FICHES)) {
    const f = nettoyerFiche(x); // une fiche
    if (f && !vus.has(f.id)) { vus.add(f.id); fiches.push(f); } // gardée une fois
  }
  const dossiers: DossierPj[] = []; // dossiers propres
  const ids = new Set<string>(); // identifiants pris
  for (const x of (Array.isArray(o.dossiers) ? o.dossiers : []).slice(0, 500)) {
    const d = (typeof x === 'object' && x !== null ? x : {}) as Record<string, unknown>; // un dossier brut
    if (typeof d.id !== 'string' || d.id === '' || ids.has(d.id)) continue; // identifiant invalide ou doublon
    ids.add(d.id); dossiers.push({ id: d.id, nom: txt(d.nom, NOM_MAX, 'Dossier').trim() || 'Dossier', parent: typeof d.parent === 'string' ? d.parent : null }); // dossier
  }
  for (const d of dossiers) if (d.parent !== null && (!ids.has(d.parent) || d.parent === d.id)) d.parent = null; // parent inconnu : racine
  for (const d of dossiers) { // coupe les cycles
    const parcours = new Set<string>([d.id]); let p = d.parent;
    while (p !== null) { if (parcours.has(p)) { d.parent = null; break; } parcours.add(p); p = dossiers.find((e) => e.id === p)?.parent ?? null; }
  }
  for (const f of fiches) if (f.dossier && !ids.has(f.dossier)) f.dossier = null; // dossier inconnu : racine
  for (const f of [...fiches].reverse()) if (f.teinte === null || f.teinte === undefined) f.teinte = teinteSuivante(fiches.map((x) => x.teinte)); // anciens personnages : une couleur chacun, bien écartées
  return { fiches, dossiers };
}

// Ajoute une fiche en tête de liste.
export const ajouterFiche = (b: BibliothequePj, f: FicheAnneau): BibliothequePj => ({ ...b, fiches: [f, ...b.fiches.filter((x) => x.id !== f.id)].slice(0, MAX_FICHES) });
// Remplace une fiche (même identifiant).
export const remplacerFiche = (b: BibliothequePj, f: FicheAnneau): BibliothequePj => ({ ...b, fiches: b.fiches.map((x) => (x.id === f.id ? { ...f, dossier: x.dossier ?? null, teinte: x.teinte ?? f.teinte } : x)) }); // le dossier et la couleur sont ceux de la liste (une copie périmée ne les défait pas)
// Renomme une fiche.
export const renommerFiche = (b: BibliothequePj, id: string, nom: string, maintenant: number): BibliothequePj => ({ ...b, fiches: b.fiches.map((x) => (x.id === id ? { ...x, nom: nom.trim().slice(0, NOM_MAX) || x.nom, modifie: maintenant } : x)) });
// Change la couleur d'un personnage (teinte 0 à 359).
export const colorerFiche = (b: BibliothequePj, id: string, teinte: number): BibliothequePj => ({ ...b, fiches: b.fiches.map((x) => (x.id === id ? { ...x, teinte: ((Math.round(teinte) % 360) + 360) % 360 } : x)) });
// Supprime une fiche.
export const supprimerFiche = (b: BibliothequePj, id: string): BibliothequePj => ({ ...b, fiches: b.fiches.filter((x) => x.id !== id) });
// Duplique une fiche (nouvel identifiant, nom « (copie) », juste après l'original, même dossier).
export function dupliquerFiche(b: BibliothequePj, id: string, nouvelId: string, maintenant: number): BibliothequePj {
  const i = b.fiches.findIndex((x) => x.id === id); // position
  const src = b.fiches[i]; // l'original
  if (!src) return b; // introuvable
  const copie = nettoyerFiche({ ...structuredClone(src), id: nouvelId, nom: `${src.nom} (copie)`.slice(0, NOM_MAX), cree: maintenant, modifie: maintenant, teinte: teinteSuivante(b.fiches.map((x) => x.teinte)) }); // copie propre, avec sa propre couleur
  if (!copie) return b; // ne devrait pas arriver
  const fiches = [...b.fiches]; // nouvelle liste
  fiches.splice(i + 1, 0, copie); // juste après
  return { ...b, fiches: fiches.slice(0, MAX_FICHES) };
}

// SR d'un attribut = 20 − valeur (+ ajustement de l'Habileté).
export const srAttribut = (f: FicheAnneau, a: Attr): number => 20 - f.attributs[a] + f.srAjust[a];
// Nombre sûr à partir d'un texte de la fiche (« 12 » → 12, vide → 0).
export const nombreDe = (s: string): number => { const n = Number.parseInt(s, 10); return Number.isFinite(n) ? n : 0; };
// Charge de l'attirail de guerre (armes, armure, casque, bouclier), les Nains divisant par deux l'armure et le casque (arrondi au supérieur).
export function chargeAttirail(f: FicheAnneau): number {
  const armes = f.armes.reduce((s, a) => s + nombreDe(a.charge), 0); // armes
  let armure = nombreDe(f.armure.charge) + nombreDe(f.casque.charge); // armure et casque
  if (/nain/i.test(f.culture)) armure = Math.ceil(armure / 2); // Infatigable
  return armes + armure + nombreDe(f.bouclier.charge); // total
}
