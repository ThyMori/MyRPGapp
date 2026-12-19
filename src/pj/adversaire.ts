// Fiche d'adversaire / PNJ de L'Anneau Unique : le profil simplifié du Gardien des Légendes (niveau d'attribut, Endurance, Puissance, Haine ou Détermination…).
// Pur, sans DOM, testé. Seuls des intitulés et des valeurs de jeu : aucun texte du livre.
import { NOM_MAX, ent, nettoyerPj, txt, type DossierPj } from './anneau'; // outils communs aux fiches
import { teinteSuivante } from './couleurs'; // couleurs des personnages

export const LIGNES_ATTAQUES = 3; // lignes de « compétences de combat »
export const MAX_ADVERSAIRES = 300; // nombre max de fiches

// Une ligne de compétence de combat : « Épée courte 3 (3/16, Perforation) ».
export interface Attaque { arme: string; niveau: number; degats: string; blessure: string; note: string }

export type Moral = 'haine' | 'determination'; // ce qui nourrit l'adversaire : Haine (serviteurs de l'Ombre) ou Détermination (autres)

export interface FicheAdversaire {
  id: string; nom: string; // identité
  dossier?: string | null; // dossier du menu PNJ
  teinte?: number | null; // couleur propre (0 à 359)
  famille: string; // sorte d'adversaire (Orque, Bandit, Loup…) : texte libre
  niveau: number; // niveau d'attribut (remplace les trois Attributs)
  traits: string; // particularités (Circonspect, Preste…)
  endurance: number; enduranceActuelle: number; // Endurance maximale et actuelle
  puissance: number; // nombre de Blessures pour le tuer et d'attaques par round
  moral: Moral; moralMax: number; moralActuel: number; // Haine ou Détermination : maximum et actuelle
  parade: string; armure: string; // Parade (« +1 », « — ») et Armure
  attaques: Attaque[]; // compétences de combat
  capacites: string; // capacités redoutables
  notes: string; // notes libres du Gardien
  copieDe?: string | null; numero?: number; // photocopie posée sur la table : fiche d'origine et numéro (« Orque #2 ») ; absent = fiche du menu
  cree: number; modifie: number; // dates
}

export interface BibliothequeAdv { fiches: FicheAdversaire[]; dossiers: DossierPj[] } // fiches et dossiers du menu PNJ

const attaqueVide = (): Attaque => ({ arme: '', niveau: 0, degats: '', blessure: '', note: '' }); // une ligne vide

// Fiche vierge (valeurs d'un adversaire modeste).
export function ficheAdvVierge(id: string, nom: string, maintenant: number): FicheAdversaire {
  return {
    id, nom, dossier: null, teinte: null, famille: '', niveau: 2, traits: '', endurance: 10, enduranceActuelle: 10, puissance: 1,
    moral: 'determination', moralMax: 2, moralActuel: 2, parade: '', armure: '', attaques: Array.from({ length: LIGNES_ATTAQUES }, attaqueVide), capacites: '', notes: '', copieDe: null, numero: 0, cree: maintenant, modifie: maintenant,
  };
}

// Nettoie une fiche lue du stockage : null si ce n'est pas une fiche.
export function nettoyerAdv(brut: unknown): FicheAdversaire | null {
  if (typeof brut !== 'object' || brut === null) return null; // pas un objet
  const o = brut as Record<string, unknown>; // lecture libre
  const id = txt(o.id, 80); if (id === '') return null; // identifiant obligatoire
  const f = ficheAdvVierge(id, txt(o.nom, NOM_MAX, 'Sans nom').trim() || 'Sans nom', ent(o.cree, 0, 8.64e15, 0)); // base saine
  f.modifie = ent(o.modifie, 0, 8.64e15, f.cree);
  f.dossier = typeof o.dossier === 'string' && o.dossier !== '' ? o.dossier : null;
  f.teinte = typeof o.teinte === 'number' && Number.isFinite(o.teinte) ? ((Math.round(o.teinte) % 360) + 360) % 360 : null;
  f.famille = txt(o.famille, 60); f.niveau = ent(o.niveau, 0, 99, 2); f.traits = txt(o.traits, 120);
  f.endurance = ent(o.endurance, 0, 999, 10); f.enduranceActuelle = ent(o.enduranceActuelle, 0, 999, f.endurance);
  f.puissance = ent(o.puissance, 0, 99, 1);
  f.moral = o.moral === 'haine' ? 'haine' : 'determination';
  f.moralMax = ent(o.moralMax, 0, 99, 2); f.moralActuel = ent(o.moralActuel, 0, 99, f.moralMax);
  f.parade = txt(o.parade, 12); f.armure = txt(o.armure, 12);
  const liste = Array.isArray(o.attaques) ? o.attaques : []; // lignes brutes
  f.attaques = Array.from({ length: LIGNES_ATTAQUES }, (_, i) => {
    const a = (typeof liste[i] === 'object' && liste[i] !== null ? liste[i] : {}) as Record<string, unknown>;
    return { arme: txt(a.arme, 40), niveau: ent(a.niveau, 0, 99, 0), degats: txt(a.degats, 6), blessure: txt(a.blessure, 8), note: txt(a.note, 40) };
  });
  f.capacites = txt(o.capacites, 1200); f.notes = txt(o.notes, 2000);
  f.copieDe = typeof o.copieDe === 'string' && o.copieDe !== '' ? o.copieDe : null; f.numero = ent(o.numero, 0, 9999, 0); // photocopie ?
  return f;
}

// Nettoie la bibliothèque (dossiers propres comme pour les PJ, fiche au dossier inconnu = racine).
export function nettoyerAdvs(brut: unknown): BibliothequeAdv {
  const o = (typeof brut === 'object' && brut !== null ? brut : {}) as { fiches?: unknown; dossiers?: unknown };
  const dossiers = nettoyerPj({ fiches: [], dossiers: o.dossiers }).dossiers; // même nettoyage que les dossiers de PJ
  const ids = new Set(dossiers.map((d) => d.id)); const vus = new Set<string>(); const fiches: FicheAdversaire[] = [];
  for (const x of (Array.isArray(o.fiches) ? o.fiches : []).slice(0, MAX_ADVERSAIRES)) {
    const f = nettoyerAdv(x); if (!f || vus.has(f.id)) continue; vus.add(f.id);
    if (f.dossier && !ids.has(f.dossier)) f.dossier = null; // dossier inconnu : racine
    fiches.push(f);
  }
  for (const f of [...fiches].reverse()) if (f.teinte === null || f.teinte === undefined) f.teinte = teinteSuivante(fiches.map((x) => x.teinte)); // une couleur chacun
  return { fiches, dossiers };
}

export const ajouterAdv = (b: BibliothequeAdv, f: FicheAdversaire): BibliothequeAdv => ({ ...b, fiches: [f, ...b.fiches.filter((x) => x.id !== f.id)].slice(0, MAX_ADVERSAIRES) }); // en tête
export const remplacerAdv = (b: BibliothequeAdv, f: FicheAdversaire): BibliothequeAdv => ({ ...b, fiches: b.fiches.map((x) => (x.id === f.id ? { ...f, dossier: x.dossier ?? null, teinte: x.teinte ?? f.teinte } : x)) }); // le dossier ne change que par le menu
export const renommerAdv = (b: BibliothequeAdv, id: string, nom: string, maintenant: number): BibliothequeAdv => ({ ...b, fiches: b.fiches.map((x) => (x.id === id ? { ...x, nom: nom.trim().slice(0, NOM_MAX) || x.nom, modifie: maintenant } : x)) });
export const supprimerAdv = (b: BibliothequeAdv, id: string): BibliothequeAdv => ({ ...b, fiches: b.fiches.filter((x) => x.id !== id) });
export const colorerAdv = (b: BibliothequeAdv, id: string, teinte: number): BibliothequeAdv => ({ ...b, fiches: b.fiches.map((x) => (x.id === id ? { ...x, teinte: ((Math.round(teinte) % 360) + 360) % 360 } : x)) });

// Duplique une fiche (nouvel identifiant, « (copie) », juste après l'original).
export function dupliquerAdv(b: BibliothequeAdv, id: string, nouvelId: string, maintenant: number): BibliothequeAdv {
  const i = b.fiches.findIndex((x) => x.id === id); const src = b.fiches[i]; if (!src) return b; // introuvable
  const copie = nettoyerAdv({ ...structuredClone(src), id: nouvelId, nom: `${src.nom} (copie)`.slice(0, NOM_MAX), cree: maintenant, modifie: maintenant, teinte: teinteSuivante(b.fiches.map((x) => x.teinte)) });
  if (!copie) return b;
  const fiches = [...b.fiches]; fiches.splice(i + 1, 0, copie);
  return { ...b, fiches: fiches.slice(0, MAX_ADVERSAIRES) };
}

// Les fiches du menu (sans les photocopies posées sur la table).
export const fichesDuMenu = (b: BibliothequeAdv): BibliothequeAdv => ({ ...b, fiches: b.fiches.filter((f) => !f.copieDe) });

// Photocopie une fiche du menu pour la poser sur la table : « Nom #n » (n = plus grand numéro déjà pris + 1), couleur propre, pas de dossier.
// Rend la bibliothèque avec la copie, et la copie (null si la fiche n'existe pas ou si la bibliothèque est pleine).
export function photocopierAdv(b: BibliothequeAdv, sourceId: string, nouvelId: string, maintenant: number): { bib: BibliothequeAdv; copie: FicheAdversaire | null } {
  const src = b.fiches.find((x) => x.id === sourceId && !x.copieDe); if (!src || b.fiches.length >= MAX_ADVERSAIRES) return { bib: b, copie: null };
  const numero = Math.max(0, ...b.fiches.filter((x) => x.copieDe === sourceId).map((x) => x.numero ?? 0)) + 1; // numéro suivant
  const copie = nettoyerAdv({ ...structuredClone(src), id: nouvelId, nom: `${src.nom} #${numero}`.slice(0, NOM_MAX), dossier: null, copieDe: sourceId, numero, cree: maintenant, modifie: maintenant, teinte: teinteSuivante(b.fiches.map((x) => x.teinte)) });
  if (!copie) return { bib: b, copie: null };
  return { bib: { ...b, fiches: [...b.fiches, copie] }, copie };
}

// Retire les photocopies qui ne sont plus posées sur la table (ids des copies posées).
export const garderCopiesPosees = (b: BibliothequeAdv, posees: ReadonlySet<string>): BibliothequeAdv => {
  const fiches = b.fiches.filter((f) => !f.copieDe || posees.has(f.id)); return fiches.length === b.fiches.length ? b : { ...b, fiches };
};
