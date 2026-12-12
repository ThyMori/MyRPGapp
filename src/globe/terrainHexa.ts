// Logique pure de la lecture d'une tuile OpenStreetMap (sans DOM ni réseau) : chaque couleur de fond de la carte
// est reconnue comme un type de sol (forêt, champs, eau…).

export type Classe = 'eau' | 'foret' | 'prairie' | 'champs' | 'vigne' | 'urbain' | 'lande' | 'sable' | 'roche' | 'terre'; // types de sol reconnus
export const CLASSES: Classe[] = ['eau', 'foret', 'prairie', 'champs', 'vigne', 'urbain', 'lande', 'sable', 'roche', 'terre']; // ordre fixe (indice = place dans les compteurs)

// Couleurs de fond de la carte standard d'OpenStreetMap (surfaces seulement) et la classe qu'elles disent.
const PALETTE: { c: [number, number, number]; classe: Classe }[] = [
  { c: [170, 211, 223], classe: 'eau' }, // eau
  { c: [173, 209, 158], classe: 'foret' }, // bois, forêt
  { c: [205, 235, 176], classe: 'prairie' }, // herbe, prairie
  { c: [200, 250, 204], classe: 'prairie' }, // parc
  { c: [238, 240, 213], classe: 'champs' }, // terres cultivées
  { c: [174, 223, 163], classe: 'vigne' }, // vigne, verger
  { c: [224, 223, 223], classe: 'urbain' }, // zone résidentielle
  { c: [217, 208, 201], classe: 'urbain' }, // bâtiment
  { c: [242, 217, 216], classe: 'urbain' }, // commerces, bureaux
  { c: [255, 214, 209], classe: 'urbain' }, // centre commercial
  { c: [235, 219, 232], classe: 'urbain' }, // industrie
  { c: [214, 217, 159], classe: 'lande' }, // lande
  { c: [200, 215, 171], classe: 'lande' }, // broussaille
  { c: [245, 233, 198], classe: 'sable' }, // sable
  { c: [255, 241, 186], classe: 'sable' }, // plage
  { c: [238, 229, 220], classe: 'roche' }, // roche nue
  { c: [242, 239, 233], classe: 'terre' }, // fond sans rien de particulier
];
const ECART_MAX = 14; // écart de couleur au-delà duquel le pixel (route, texte, contour) est ignoré

// Classe d'un pixel, ou -1 s'il ne ressemble à aucune surface (indice dans CLASSES sinon).
export function classer(r: number, g: number, b: number): number {
  let meilleur = -1; // indice de la classe trouvée
  let dMin = ECART_MAX * ECART_MAX; // plus petit écart (au carré) accepté
  for (const p of PALETTE) {
    const d = (r - p.c[0]) ** 2 + (g - p.c[1]) ** 2 + (b - p.c[2]) ** 2; // écart de couleur
    if (d < dMin) { dMin = d; meilleur = CLASSES.indexOf(p.classe); } // plus proche
  }
  return meilleur;
}

// Longitude et latitude (degrés) du point (px, py) de la tuile (z, x, y) ; px et py vont de 0 à 256.
export function pointTuile(z: number, x: number, y: number, px: number, py: number): { lon: number; lat: number } {
  const n = 2 ** z; // tuiles par côté
  const lon = ((x + px / 256) / n) * 360 - 180; // longitude
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + py / 256)) / n))) * 180) / Math.PI; // latitude
  return { lon, lat };
}
