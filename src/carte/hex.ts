// Grille d'hexagones (pointe en haut), en coordonnées axiales (q, r). Fonctions pures, sans DOM.
// Référence : repère « pixel » avec x vers la droite et y vers le bas ; un hexagone a pour taille le rayon `taille` (centre → sommet).

export interface Hex {
  q: number; // colonne (axe incliné)
  r: number; // rangée
}

// Clé texte d'un hexagone (pour les tables).
export function cle(h: Hex): string {
  return `${h.q},${h.r}`; // « q,r »
}

// Relit une clé « q,r » (null si elle est abîmée).
export function deCle(k: string): Hex | null {
  const m = /^(-?\d+),(-?\d+)$/.exec(k); // deux entiers séparés par une virgule
  return m ? { q: Number(m[1]), r: Number(m[2]) } : null; // hexagone ou rien
}

// Les six directions voisines.
export const VOISINS: Hex[] = [
  { q: 1, r: 0 }, { q: 1, r: -1 }, { q: 0, r: -1 }, { q: -1, r: 0 }, { q: -1, r: 1 }, { q: 0, r: 1 },
];

// Les six hexagones voisins.
export function voisins(h: Hex): Hex[] {
  return VOISINS.map((d) => ({ q: h.q + d.q, r: h.r + d.r })); // décalage dans chaque direction
}

// Distance en nombre de cases entre deux hexagones.
export function distance(a: Hex, b: Hex): number {
  const dq = a.q - b.q; // écart de colonne
  const dr = a.r - b.r; // écart de rangée
  return (Math.abs(dq) + Math.abs(dq + dr) + Math.abs(dr)) / 2; // distance en coordonnées cubiques
}

// Tous les hexagones à `rayon` cases ou moins du centre (le centre compris).
export function disque(centre: Hex, rayon: number): Hex[] {
  const out: Hex[] = []; // résultat
  for (let dq = -rayon; dq <= rayon; dq++) {
    for (let dr = Math.max(-rayon, -dq - rayon); dr <= Math.min(rayon, -dq + rayon); dr++) out.push({ q: centre.q + dq, r: centre.r + dr }); // cases du disque
  }
  return out;
}

// Centre d'un hexagone, en pixels (ou en mètres : même formule, `taille` = rayon).
export function versPixel(h: Hex, taille: number): { x: number; y: number } {
  return { x: taille * Math.sqrt(3) * (h.q + h.r / 2), y: taille * 1.5 * h.r }; // pointe en haut
}

// Hexagone qui contient un point (arrondi en coordonnées cubiques).
export function depuisPixel(x: number, y: number, taille: number): Hex {
  const qf = ((Math.sqrt(3) / 3) * x - (1 / 3) * y) / taille; // colonne fractionnaire
  const rf = ((2 / 3) * y) / taille; // rangée fractionnaire
  let q = Math.round(qf); // colonne arrondie
  let r = Math.round(rf); // rangée arrondie
  const s = Math.round(-qf - rf); // troisième coordonnée cubique arrondie
  const dq = Math.abs(q - qf); // erreur de colonne
  const dr = Math.abs(r - rf); // erreur de rangée
  const ds = Math.abs(s - (-qf - rf)); // erreur de la troisième
  if (dq > dr && dq > ds) q = -r - s; // la colonne est la plus fausse : on la recalcule
  else if (dr > ds) r = -q - s; // la rangée est la plus fausse : on la recalcule
  return { q: q + 0, r: r + 0 }; // « + 0 » évite −0
}

// Les six sommets d'un hexagone (pour le dessin), en pixels.
export function sommets(h: Hex, taille: number): { x: number; y: number }[] {
  const c = versPixel(h, taille); // centre
  return Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 180) * (60 * i - 30); // angle du sommet (pointe en haut)
    return { x: c.x + taille * Math.cos(a), y: c.y + taille * Math.sin(a) }; // sommet
  });
}
