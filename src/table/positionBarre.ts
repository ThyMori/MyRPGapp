// Position d'une barre flottante (déplaçable) : la garde entièrement visible dans sa zone. Pur, sans DOM.

export interface PosBarre { x: number; y: number } // coin haut gauche, dans le repère de la zone

// Borne la position pour que la barre (taille w × h) reste dans la zone, à `marge` des bords. Une barre plus grande que la zone se cale en haut à gauche.
export function borneBarre(p: PosBarre, taille: { w: number; h: number }, zone: { w: number; h: number }, marge = 8): PosBarre {
  const x = Number.isFinite(p.x) ? p.x : marge; // abscisse sûre
  const y = Number.isFinite(p.y) ? p.y : marge; // ordonnée sûre
  const maxX = Math.max(marge, zone.w - taille.w - marge); // plus loin à droite
  const maxY = Math.max(marge, zone.h - taille.h - marge); // plus bas
  return { x: Math.min(maxX, Math.max(marge, x)), y: Math.min(maxY, Math.max(marge, y)) }; // dans la zone
}

// Lit une position enregistrée (null si elle est inutilisable).
export function nettoyerPosBarre(brut: unknown): PosBarre | null {
  if (typeof brut !== 'object' || brut === null) return null; // rien
  const o = brut as Record<string, unknown>; // champs
  return typeof o.x === 'number' && typeof o.y === 'number' && Number.isFinite(o.x) && Number.isFinite(o.y) ? { x: o.x, y: o.y } : null; // deux nombres finis
}
