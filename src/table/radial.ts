// Géométrie du menu radial (appui long sur un objet) : place des boutons, bouton visé par le doigt. Fonctions pures, testées.

export const RAYON_RADIAL = 84; // distance entre le centre du menu et ses boutons, en pixels
export const TAILLE_BOUTON_RADIAL = 56; // diamètre d'un bouton
export const ZONE_MORTE_RADIAL = 28; // tant que le doigt reste si près du centre, aucun bouton n'est visé

// Place des n boutons sur le cercle, le premier en haut, dans le sens des aiguilles d'une montre.
export function positionsRadial(n: number, rayon: number = RAYON_RADIAL): { x: number; y: number }[] {
  return Array.from({ length: n }, (_, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / Math.max(1, n); // angle du bouton i
    return { x: Math.round(Math.cos(a) * rayon * 100) / 100, y: Math.round(Math.sin(a) * rayon * 100) / 100 }; // position par rapport au centre
  });
}

// Bouton visé quand le doigt est à (dx, dy) du centre (null près du centre ou s'il n'y a aucun bouton).
export function indiceVise(dx: number, dy: number, n: number): number | null {
  if (n <= 0 || Math.hypot(dx, dy) < ZONE_MORTE_RADIAL) return null; // trop près du centre
  const a = (Math.atan2(dy, dx) + Math.PI / 2 + 2 * Math.PI) % (2 * Math.PI); // angle depuis le haut, sens horaire
  const part = (2 * Math.PI) / n; // secteur d'un bouton
  return Math.floor((a + part / 2) / part) % n; // secteur le plus proche
}

// Centre du menu ramené dans la surface pour que tous les boutons restent visibles.
export function centreRadial(x: number, y: number, largeur: number, hauteur: number): { x: number; y: number } {
  const marge = RAYON_RADIAL + TAILLE_BOUTON_RADIAL / 2 + 4; // place nécessaire autour du centre
  const borne = (v: number, taille: number) => (taille <= 2 * marge ? taille / 2 : Math.min(taille - marge, Math.max(marge, v))); // surface trop petite : au milieu
  return { x: borne(x, largeur), y: borne(y, hauteur) }; // centre sûr
}

// Un doigt a-t-il bougé assez pour que ce ne soit plus un appui long ?
export const DELAI_APPUI_LONG = 450; // millisecondes
export const TOLERANCE_APPUI_LONG = 8; // pixels
export function aBouge(dx: number, dy: number): boolean {
  return Math.hypot(dx, dy) > TOLERANCE_APPUI_LONG; // plus loin que la tolérance
}
