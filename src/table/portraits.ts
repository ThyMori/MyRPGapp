// Portraits des personnages (images rondes des médaillons de la table) : table clé → data URL JPEG minuscule. Pur, testé.

export const COTE_PORTRAIT = 128; // côté de l'image gardée, en pixels
export const MAX_PORTRAITS = 60; // nombre de portraits gardés
const MAX_CARACTERES = 60000; // taille maximale d'un portrait (data URL)

export type Portraits = Record<string, string>; // « brp:id » → data URL

// Clé d'un personnage.
export function clePortrait(jeu: string, persoId: string): string {
  return `${jeu}:${persoId}`;
}

// Nettoie ce qui a été lu du disque : seulement des images JPEG ou PNG en data URL, pas trop lourdes, pas trop nombreuses.
export function nettoyerPortraits(brut: unknown): Portraits {
  const sortie: Portraits = {};
  if (typeof brut !== 'object' || brut === null) return sortie; // rien de valable
  for (const [k, v] of Object.entries(brut as Record<string, unknown>)) {
    if (typeof v !== 'string' || v.length > MAX_CARACTERES || !/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(v)) continue; // refusé
    sortie[k.slice(0, 80)] = v; // gardé
    if (Object.keys(sortie).length >= MAX_PORTRAITS) break; // plafond
  }
  return sortie;
}

// Carré à découper au centre d'une image w × h : { x, y, c }.
export function carreCentral(w: number, h: number): { x: number; y: number; c: number } {
  const c = Math.max(1, Math.min(w, h)); // côté du carré
  return { x: Math.floor((w - c) / 2), y: Math.floor((h - c) / 2), c };
}
