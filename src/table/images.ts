// Images des cartes : calculs de taille, contrôle des données reçues, banque d'images. Fonctions pures (la vraie banque IndexedDB est dans src/state/images.ts).
import type { ObjetTable, TableJeu } from './model'; // modèle

export const COTE_IMAGE_MAX = 2048; // côté le plus long d'une image gardée, en pixels
export const IMAGE_CARACTERES_MAX = 6_000_000; // une image (texte base64) plus lourde est refusée à l'import
export const IMAGE_OCTETS_MAX = 40_000_000; // un fichier image de plus de 40 Mo n'est même pas lu
export const CIBLE_CARACTERES = 1_500_000; // on réduit l'image jusqu'à passer sous cette taille (≈ 1,1 Mo)

// Taille réduite pour que le plus grand côté ne dépasse pas `max` (jamais d'agrandissement, au moins 1 pixel).
export function tailleReduite(w: number, h: number, max: number = COTE_IMAGE_MAX): { w: number; h: number } {
  const lw = Math.max(1, Math.round(Number.isFinite(w) ? w : 1)); // largeur sûre
  const lh = Math.max(1, Math.round(Number.isFinite(h) ? h : 1)); // hauteur sûre
  const k = Math.min(1, max / Math.max(lw, lh)); // facteur de réduction
  return { w: Math.max(1, Math.round(lw * k)), h: Math.max(1, Math.round(lh * k)) }; // taille finale
}

// Les essais de réduction, du moins au plus agressif (côté maximal en pixels, qualité JPEG).
export const ESSAIS_REDUCTION: ReadonlyArray<{ cote: number; qualite: number }> = [
  { cote: 2048, qualite: 0.85 },
  { cote: 2048, qualite: 0.7 },
  { cote: 1600, qualite: 0.7 },
  { cote: 1200, qualite: 0.6 },
];

// Vrai si le texte est une image en « data URL » sûre : jpeg, png ou webp, en base64, de taille raisonnable.
export function estImageSure(s: unknown): s is string {
  if (typeof s !== 'string' || s.length > IMAGE_CARACTERES_MAX) return false; // pas un texte ou trop gros
  const m = /^data:image\/(?:jpeg|png|webp);base64,/.exec(s); // début attendu
  if (!m) return false; // autre type (svg exclu : il peut contenir du script)
  return /^[A-Za-z0-9+/]*={0,2}$/.test(s.slice(m[0].length)); // le reste est du base64
}

// Identifiants d'images utilisés par des cartes.
export function imagesDe(objets: ObjetTable[]): string[] {
  const ids = new Set<string>(); // identifiants distincts
  for (const o of objets) if (o.type === 'carte' && o.imageId) ids.add(o.imageId); // cartes avec image
  return [...ids]; // liste
}

// Parmi les identifiants `candidats`, ceux qu'aucune table n'utilise plus (donc à effacer de la banque).
export function imagesLibres(tables: TableJeu[], candidats: string[]): string[] {
  const utilisees = new Set<string>(); // images encore utilisées
  for (const t of tables) for (const id of imagesDe(t.objets)) utilisees.add(id); // toutes les tables
  return candidats.filter((id) => !utilisees.has(id)); // inutilisées
}

// La banque d'images : un identifiant → une image (data URL).
export interface BanqueImages {
  durable: boolean; // false = en mémoire seulement (perdue à la fermeture)
  lire(id: string): Promise<string | undefined>; // l'image (undefined si absente)
  ecrire(id: string, image: string): Promise<boolean>; // false si le stockage a refusé
  supprimer(id: string): Promise<void>; // efface (sans erreur si absente)
}

// Banque en mémoire : repli quand IndexedDB est indisponible (navigation privée…), et outil de test.
export function banqueMemoire(): BanqueImages {
  const m = new Map<string, string>(); // contenu
  return {
    durable: false, // ne survit pas à la fermeture
    lire: async (id) => m.get(id), // lecture
    ecrire: async (id, image) => { m.set(id, image); return true; }, // écriture
    supprimer: async (id) => { m.delete(id); }, // effacement
  };
}
