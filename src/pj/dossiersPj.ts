// Dossiers du menu PJ : créer, renommer, déplacer, supprimer, ranger un personnage. Pur, sans DOM, testé.
// Supprimer un dossier ne supprime JAMAIS de personnage : son contenu remonte d'un niveau.
import type { DossierPj } from './anneau'; // données

// Ce qu'il faut à un élément rangé dans un dossier (personnage, voyage…) et à une bibliothèque de ces éléments.
export interface Rangeable { id: string; dossier?: string | null }
export interface BibliothequeRangee<F extends Rangeable = Rangeable> { fiches: F[]; dossiers: DossierPj[] }

export const DOSSIERS_PJ_MAX = 500; // garde-fou

// Tous les descendants d'un dossier (lui compris).
export function descendantsPj(dossiers: readonly DossierPj[], id: string): Set<string> {
  const res = new Set<string>([id]); // le dossier lui-même
  let ajoute = true; // on continue tant qu'on trouve des enfants
  while (ajoute) {
    ajoute = false;
    for (const d of dossiers) if (d.parent !== null && res.has(d.parent) && !res.has(d.id)) { res.add(d.id); ajoute = true; } // enfant trouvé
  }
  return res;
}

// Les dossiers d'un niveau, triés par nom.
export function dossiersDePj<F extends Rangeable>(b: BibliothequeRangee<F>, parent: string | null): DossierPj[] {
  return b.dossiers.filter((d) => d.parent === parent).sort((x, y) => x.nom.localeCompare(y.nom, 'fr', { numeric: true }));
}

// Les personnages d'un niveau, dans l'ordre de la liste.
export function fichesDePj<F extends Rangeable>(b: BibliothequeRangee<F>, dossier: string | null): F[] {
  return b.fiches.filter((f) => (f.dossier ?? null) === dossier);
}

// Chemin d'un dossier : « Campagne › Compagnie ».
export function cheminPj<F extends Rangeable>(b: BibliothequeRangee<F>, id: string | null): string {
  const noms: string[] = []; let p = id; let garde = 0; // noms de bas en haut
  while (p !== null && garde++ < 100) { const d = b.dossiers.find((e) => e.id === p); if (!d) break; noms.unshift(d.nom); p = d.parent; }
  return noms.length === 0 ? 'Racine' : noms.join(' › ');
}

const nomSurPj = (nom: string, repli: string): string => nom.replace(/\s+/g, ' ').trim().slice(0, 80) || repli; // nom propre

// Ajoute un dossier (parent inconnu : racine).
export function ajouterDossierPj<F extends Rangeable>(b: BibliothequeRangee<F>, id: string, nom: string, parent: string | null): BibliothequeRangee<F> {
  if (b.dossiers.length >= DOSSIERS_PJ_MAX) return b; // plafond
  const p = parent !== null && b.dossiers.some((d) => d.id === parent) ? parent : null; // parent connu ou racine
  return { ...b, dossiers: [...b.dossiers, { id, nom: nomSurPj(nom, 'Dossier'), parent: p }] };
}

// Renomme un dossier.
export function renommerDossierPj<F extends Rangeable>(b: BibliothequeRangee<F>, id: string, nom: string): BibliothequeRangee<F> {
  return { ...b, dossiers: b.dossiers.map((d) => (d.id === id ? { ...d, nom: nomSurPj(nom, d.nom) } : d)) };
}

// Déplace un dossier (jamais dans lui-même ni dans un de ses descendants). Rend la même bibliothèque si refusé.
export function deplacerDossierPj<F extends Rangeable>(b: BibliothequeRangee<F>, id: string, parent: string | null): BibliothequeRangee<F> {
  if (parent !== null && (descendantsPj(b.dossiers, id).has(parent) || !b.dossiers.some((d) => d.id === parent))) return b; // refusé
  if (!b.dossiers.some((d) => d.id === id)) return b; // inconnu
  return { ...b, dossiers: b.dossiers.map((d) => (d.id === id ? { ...d, parent } : d)) };
}

// Range un personnage dans un dossier (null = racine). Rend la même bibliothèque si le dossier est inconnu.
export function deplacerFichePj<F extends Rangeable>(b: BibliothequeRangee<F>, id: string, dossier: string | null): BibliothequeRangee<F> {
  if (dossier !== null && !b.dossiers.some((d) => d.id === dossier)) return b; // dossier inconnu
  return { ...b, fiches: b.fiches.map((f) => (f.id === id ? { ...f, dossier } as F : f)) };
}

// Supprime un dossier : sous-dossiers et personnages remontent dans son parent, rien n'est perdu.
export function supprimerDossierPj<F extends Rangeable>(b: BibliothequeRangee<F>, id: string): BibliothequeRangee<F> {
  const d = b.dossiers.find((x) => x.id === id); if (!d) return b; // inconnu
  return {
    dossiers: b.dossiers.filter((x) => x.id !== id).map((x) => (x.parent === id ? { ...x, parent: d.parent } : x)), // sous-dossiers remontés
    fiches: b.fiches.map((f) => ((f.dossier ?? null) === id ? { ...f, dossier: d.parent } as F : f)), // personnages remontés
  };
}
