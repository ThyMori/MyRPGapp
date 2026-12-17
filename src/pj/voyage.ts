// Fiche « Voyage » (journal de voyage) : données sérialisables (sans DOM), nettoyage à la lecture et liste des voyages.
// Inspirée d'un journal de voyage pour jeu de rôle : carnet de route, compagnie, montures, journal, itinéraire sur hexagones, six événements.
import { NOM_MAX, ent, txt, type DossierPj } from './anneau'; // outils de nettoyage communs
import type { BibliothequeRangee } from './dossiersPj'; // dossiers

export const MAX_VOYAGES = 200; // nombre max de voyages
export const LIGNES_COMPAGNIE = 6; // membres de la compagnie
export const LIGNES_MONTURES = 6; // poneys et chevaux
export const NB_EVENEMENTS = 6; // événements imprimés sur la feuille (on peut en ajouter)
export const MAX_EVENEMENTS = 40; // plafond d'événements
export const FATIGUE_MAX = 10; // cases de fatigue par membre
export const HEX_COLONNES = 20; // colonnes de la carte d'itinéraire
export const HEX_LIGNES = 13; // lignes de la carte d'itinéraire
export const HEX_TOTAL = HEX_COLONNES * HEX_LIGNES; // nombre d'hexagones

export interface Membre { nom: string; role: string; fatigue: number } // un membre de la compagnie
export interface Monture { nom: string; vigueur: string } // un poney ou un cheval
export interface Evenement { cible: string; evenement: string; consequence: string; hex: number | null } // hex : hexagone de l'itinéraire où il a lieu (null = sans lieu) // un événement en route

// Le tracé d'un voyage dessiné sur une carte de la table : la carte, les étapes (centres des hexagones, en largeurs d'image) et ce qu'on en a tiré.
export interface TraceVoyage { carteId: string; nom: string; etapes: { x: number; y: number }[]; chemin: { x: number; y: number }[]; hexagones: number; distance: string; couleur: string } // chemin = centres de tous les hexagones traversés

export interface FicheVoyage {
  id: string; nom: string; // identité (nom du voyage : « Vers Bree », « De Bree à Fondcombe »…)
  dossier?: string | null; // dossier du menu Voyage (absent ou null = racine)
  annee: string; saison: string; depart: string; destination: string; duree: string; // carnet de route
  compagnie: Membre[]; // la compagnie (6 lignes)
  montures: Monture[]; // poneys et chevaux (6 lignes)
  journal: string; // journal libre
  itineraire: number[]; // hexagones parcourus, dans l'ordre (indices dans la grille)
  trace: TraceVoyage | null; // tracé dessiné sur une carte (null = voyage sans carte)
  evenements: Evenement[]; // six événements
  cree: number; modifie: number; // dates (ms)
}

export type BibliothequeVoyage = BibliothequeRangee<FicheVoyage>; // voyages et dossiers

// Un voyage vierge.
export function voyageVierge(id: string, nom: string, maintenant: number): FicheVoyage {
  return {
    id, nom: nom.trim().slice(0, NOM_MAX) || 'Voyage', dossier: null, annee: '', saison: '', depart: '', destination: '', duree: '',
    compagnie: Array.from({ length: LIGNES_COMPAGNIE }, () => ({ nom: '', role: '', fatigue: 0 })),
    montures: Array.from({ length: LIGNES_MONTURES }, () => ({ nom: '', vigueur: '' })),
    journal: '', itineraire: [], trace: null,
    evenements: Array.from({ length: NB_EVENEMENTS }, () => ({ cible: '', evenement: '', consequence: '', hex: null })),
    cree: maintenant, modifie: maintenant,
  };
}

const objet = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {}); // objet sûr
const liste = (v: unknown): unknown[] => (Array.isArray(v) ? v : []); // tableau sûr

// Nettoie un voyage lu du stockage : jamais d'erreur, null seulement s'il n'a pas d'identifiant.
export function nettoyerVoyage(brut: unknown): FicheVoyage | null {
  const o = objet(brut); // champs bruts
  if (typeof o.id !== 'string' || o.id === '') return null; // sans identifiant
  const f = voyageVierge(o.id, txt(o.nom, NOM_MAX, 'Voyage').trim() || 'Voyage', ent(o.cree, 0, 8.64e15, 0)); // base saine
  f.dossier = typeof o.dossier === 'string' ? o.dossier : null; // dossier (vérifié par la bibliothèque)
  f.annee = txt(o.annee, 30); f.saison = txt(o.saison, 30); f.depart = txt(o.depart, 60); f.destination = txt(o.destination, 60); f.duree = txt(o.duree, 40); // carnet de route
  liste(o.compagnie).slice(0, LIGNES_COMPAGNIE).forEach((x, i) => { const m = objet(x); f.compagnie[i] = { nom: txt(m.nom, 40), role: txt(m.role, 30), fatigue: ent(m.fatigue, 0, FATIGUE_MAX, 0) }; });
  liste(o.montures).slice(0, LIGNES_MONTURES).forEach((x, i) => { const m = objet(x); f.montures[i] = { nom: txt(m.nom, 40), vigueur: txt(m.vigueur, 8) }; });
  f.journal = txt(o.journal, 4000);
  const vus = new Set<number>(); // hexagones déjà pris
  for (const n of liste(o.itineraire).slice(0, HEX_TOTAL)) { if (typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < HEX_TOTAL && !vus.has(n)) { vus.add(n); f.itineraire.push(n); } }
  const tr = objet(o.trace); // tracé sur une carte
  if (typeof tr.carteId === 'string' && tr.carteId !== '') {
    const points = (v: unknown, max: number): { x: number; y: number }[] => liste(v).slice(0, max).map(objet).filter((p) => typeof p.x === 'number' && Number.isFinite(p.x) && typeof p.y === 'number' && Number.isFinite(p.y)).map((p) => ({ x: p.x as number, y: p.y as number }));
    f.trace = { carteId: tr.carteId, nom: txt(tr.nom, NOM_MAX), etapes: points(tr.etapes, 200), chemin: points(tr.chemin, 2000), hexagones: ent(tr.hexagones, 0, 100000, 0), distance: txt(tr.distance, 40), couleur: /^#[0-9a-fA-F]{6}$/.test(String(tr.couleur)) ? String(tr.couleur).toLowerCase() : '' };
  }
  liste(o.evenements).slice(0, MAX_EVENEMENTS).forEach((x, i) => { const e = objet(x); f.evenements[i] = { cible: txt(e.cible, 60), evenement: txt(e.evenement, 120), consequence: txt(e.consequence, 120), hex: typeof e.hex === 'number' && Number.isInteger(e.hex) && e.hex >= 0 && e.hex < HEX_TOTAL ? e.hex : null }; });
  f.modifie = ent(o.modifie, 0, 8.64e15, f.cree); // date
  return f;
}

// Ajoute un événement vide à la fin (plafonné).
export function ajouterEvenement(l: readonly Evenement[]): Evenement[] {
  return l.length >= MAX_EVENEMENTS ? [...l] : [...l, { cible: '', evenement: '', consequence: '', hex: null }];
}
// Ajoute un événement vide lié à un hexagone de l'itinéraire.
export function ajouterEvenementIci(l: readonly Evenement[], hex: number): Evenement[] {
  return l.length >= MAX_EVENEMENTS || !Number.isInteger(hex) || hex < 0 || hex >= HEX_TOTAL ? [...l] : [...l, { cible: '', evenement: '', consequence: '', hex }];
}
// Indices des événements d'un hexagone.
export const evenementsDe = (l: readonly Evenement[], hex: number): number[] => l.flatMap((e, i) => (e.hex === hex ? [i] : []));
// Retire un événement AJOUTÉ (les six imprimés sur la feuille restent toujours).
export function retirerEvenement(l: readonly Evenement[], i: number): Evenement[] {
  return i < NB_EVENEMENTS || i >= l.length ? [...l] : l.filter((_, k) => k !== i);
}

// Nettoie la bibliothèque lue du stockage (dossiers sans cycle, voyage au dossier inconnu → racine).
export function nettoyerVoyages(brut: unknown): BibliothequeVoyage {
  const o = objet(brut); // lecture libre
  const vus = new Set<string>(); const fiches: FicheVoyage[] = []; // voyages gardés
  for (const x of liste(o.fiches).slice(0, MAX_VOYAGES)) { const f = nettoyerVoyage(x); if (f && !vus.has(f.id)) { vus.add(f.id); fiches.push(f); } }
  const dossiers: DossierPj[] = []; const ids = new Set<string>(); // dossiers propres
  for (const x of liste(o.dossiers).slice(0, 500)) {
    const d = objet(x); if (typeof d.id !== 'string' || d.id === '' || ids.has(d.id)) continue; // invalide ou doublon
    ids.add(d.id); dossiers.push({ id: d.id, nom: txt(d.nom, NOM_MAX, 'Dossier').trim() || 'Dossier', parent: typeof d.parent === 'string' ? d.parent : null });
  }
  for (const d of dossiers) if (d.parent !== null && (!ids.has(d.parent) || d.parent === d.id)) d.parent = null; // parent inconnu : racine
  for (const d of dossiers) { // coupe les cycles
    const parcours = new Set<string>([d.id]); let p = d.parent;
    while (p !== null) { if (parcours.has(p)) { d.parent = null; break; } parcours.add(p); p = dossiers.find((e) => e.id === p)?.parent ?? null; }
  }
  for (const f of fiches) if (f.dossier && !ids.has(f.dossier)) f.dossier = null; // dossier inconnu : racine
  return { fiches, dossiers };
}

// Ajoute un voyage en tête de liste.
export const ajouterVoyage = (b: BibliothequeVoyage, f: FicheVoyage): BibliothequeVoyage => ({ ...b, fiches: [f, ...b.fiches.filter((x) => x.id !== f.id)].slice(0, MAX_VOYAGES) });
// Remplace un voyage (même identifiant) ; son dossier est celui de la liste.
export const remplacerVoyage = (b: BibliothequeVoyage, f: FicheVoyage): BibliothequeVoyage => ({ ...b, fiches: b.fiches.map((x) => (x.id === f.id ? { ...f, dossier: x.dossier ?? null } : x)) });
// Renomme un voyage.
export const renommerVoyage = (b: BibliothequeVoyage, id: string, nom: string, maintenant: number): BibliothequeVoyage => ({ ...b, fiches: b.fiches.map((x) => (x.id === id ? { ...x, nom: nom.trim().slice(0, NOM_MAX) || x.nom, modifie: maintenant } : x)) });
// Supprime un voyage.
export const supprimerVoyage = (b: BibliothequeVoyage, id: string): BibliothequeVoyage => ({ ...b, fiches: b.fiches.filter((x) => x.id !== id) });
// Duplique un voyage (nouvel identifiant, nom « (copie) », juste après l'original).
export function dupliquerVoyage(b: BibliothequeVoyage, id: string, nouvelId: string, maintenant: number): BibliothequeVoyage {
  const i = b.fiches.findIndex((x) => x.id === id); const src = b.fiches[i]; if (!src) return b; // introuvable
  const copie = nettoyerVoyage({ ...structuredClone(src), id: nouvelId, nom: `${src.nom} (copie)`.slice(0, NOM_MAX), cree: maintenant, modifie: maintenant }); if (!copie) return b;
  const fiches = [...b.fiches]; fiches.splice(i + 1, 0, copie); return { ...b, fiches: fiches.slice(0, MAX_VOYAGES) };
}

// Marque ou démarque un hexagone de l'itinéraire : un hexagone déjà parcouru est retiré, sinon il s'ajoute à la fin (les numéros suivent l'ordre).
export function basculerHexagone(itineraire: readonly number[], hex: number): number[] {
  if (!Number.isInteger(hex) || hex < 0 || hex >= HEX_TOTAL) return [...itineraire]; // hors grille
  return itineraire.includes(hex) ? itineraire.filter((n) => n !== hex) : [...itineraire, hex]; // retiré ou ajouté
}

// Niveau de fatigue après un toucher sur la case n (1 à 10) : retoucher le niveau actuel le baisse d'un cran.
export function fatigueApresToucher(actuel: number, n: number): number {
  const k = Math.min(FATIGUE_MAX, Math.max(1, Math.round(n))); // case visée
  return k === actuel ? k - 1 : k; // même case : on enlève
}

// Centre d'un hexagone (pointe en haut) dans la grille : r = rayon ; les lignes impaires sont décalées d'un demi-hexagone.
export function centreHexagone(i: number, r: number): { x: number; y: number } {
  const c = i % HEX_COLONNES; const l = Math.floor(i / HEX_COLONNES); // colonne, ligne
  const largeur = Math.sqrt(3) * r; // largeur d'un hexagone
  return { x: largeur / 2 + c * largeur + (l % 2 === 1 ? largeur / 2 : 0), y: r + l * 1.5 * r }; // position
}
