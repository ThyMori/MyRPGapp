// Géométrie du menu radial (appui long sur un objet) : place des boutons, bouton visé par le doigt. Fonctions pures, testées.

export const RAYON_RADIAL = 84; // distance entre le centre du menu et ses boutons, en pixels
export const TAILLE_BOUTON_RADIAL = 56; // diamètre d'un bouton (ancien menu en couronne)
export const RAYON_EXTERIEUR = 124; // rayon du camembert
export const RAYON_INTERIEUR = 36; // rayon du disque central (fermer / annuler)
export const ZONE_MORTE_RADIAL = RAYON_INTERIEUR; // tant que le doigt reste si près du centre, aucun bouton n'est visé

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
  const marge = RAYON_EXTERIEUR + 4; // place nécessaire autour du centre
  const borne = (v: number, taille: number) => (taille <= 2 * marge ? taille / 2 : Math.min(taille - marge, Math.max(marge, v))); // surface trop petite : au milieu
  return { x: borne(x, largeur), y: borne(y, hauteur) }; // centre sûr
}

// Un doigt a-t-il bougé assez pour que ce ne soit plus un appui long ?
export const DELAI_APPUI_LONG = 450; // millisecondes
export const TOLERANCE_APPUI_LONG = 8; // pixels
export function aBouge(dx: number, dy: number): boolean {
  return Math.hypot(dx, dy) > TOLERANCE_APPUI_LONG; // plus loin que la tolérance
}

// Point à l'angle `a` (radians, 0 = droite) et au rayon `r`.
const pt = (a: number, r: number): string => `${Math.round(Math.cos(a) * r * 100) / 100} ${Math.round(Math.sin(a) * r * 100) / 100}`;

// Tracé SVG de la part i sur n (centrée sur sa direction, la première en haut), entre deux rayons : un morceau de camembert.
export function trace_part(i: number, n: number, ri: number = RAYON_INTERIEUR, re: number = RAYON_EXTERIEUR): string {
  if (n <= 1) return `M ${re} 0 A ${re} ${re} 0 1 1 ${-re} 0 A ${re} ${re} 0 1 1 ${re} 0 Z M ${ri} 0 A ${ri} ${ri} 0 1 0 ${-ri} 0 A ${ri} ${ri} 0 1 0 ${ri} 0 Z`; // une seule part : couronne entière
  const part = (2 * Math.PI) / n; // angle d'une part
  const a0 = -Math.PI / 2 + (i - 0.5) * part; // début
  const a1 = a0 + part; // fin
  const grand = part > Math.PI ? 1 : 0; // arc de plus d'un demi-tour
  return `M ${pt(a0, re)} A ${re} ${re} 0 ${grand} 1 ${pt(a1, re)} L ${pt(a1, ri)} A ${ri} ${ri} 0 ${grand} 0 ${pt(a0, ri)} Z`; // bord extérieur, côté, bord intérieur
}
