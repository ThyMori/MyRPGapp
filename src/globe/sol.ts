// Logique pure du sol redessiné (sans DOM ni réseau) : une tuile OpenStreetMap est relue pixel par pixel
// et redessinée en couleurs unies, sans texte ni contours. Routes et cours d'eau restent à leur vraie place.
import { CLASSES, classer } from './terrainHexa'; // types de sol et reconnaissance des couleurs

const ROUTE = CLASSES.length; // numéro de la classe « route »
const INCONNU = -1; // pixel sans classe (texte, contour…)

// Couleurs des routes de la carte standard : blanc (rues), jaune (secondaires), orange (principales), rose (autoroutes)…
const ROUTES: [number, number, number][] = [
  [255, 255, 255], [247, 250, 191], [252, 214, 164], [249, 178, 156], [232, 146, 162], [220, 220, 220], [253, 253, 253],
];
const ECART_ROUTE = 12; // écart de couleur accepté pour une route

// Couleurs du sol redessiné (une par classe, puis la route). Ordre = CLASSES, puis route.
export const COULEURS_SOL: [number, number, number][] = [
  [64, 140, 200], // eau
  [52, 112, 62], // forêt
  [122, 178, 90], // prairie
  [206, 188, 104], // champs
  [132, 150, 70], // vigne
  [176, 160, 146], // bâti
  [146, 118, 130], // lande
  [232, 214, 156], // sable
  [140, 140, 138], // roche
  [168, 162, 112], // terre
  [244, 238, 214], // route
];

// Classe d'un pixel : un sol, la route, ou INCONNU.
function classePixel(r: number, g: number, b: number): number {
  const k = classer(r, g, b); // sol reconnu ?
  if (k >= 0) return k; // oui
  for (const c of ROUTES) if ((r - c[0]) ** 2 + (g - c[1]) ** 2 + (b - c[2]) ** 2 < ECART_ROUTE * ECART_ROUTE) return ROUTE; // une route
  return INCONNU; // texte, contour, symbole
}

// Classes d'une tuile 256 × 256 (RGBA), les pixels inconnus étant remplis par leurs voisins (3 passes), puis par « terre ».
export function classesTuile(pixels: Uint8ClampedArray): Int8Array {
  const n = 256; // côté de la tuile
  const cls = new Int8Array(n * n); // classe de chaque pixel
  for (let i = 0; i < n * n; i++) cls[i] = pixels[i * 4 + 3] < 200 ? INCONNU : classePixel(pixels[i * 4], pixels[i * 4 + 1], pixels[i * 4 + 2]); // classe du pixel
  for (let passe = 0; passe < 3; passe++) {
    const suite = cls.slice(); // copie pour ne pas propager dans la même passe
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x; // place du pixel
      if (cls[i] !== INCONNU) continue; // déjà connu
      // on préfère un sol à une route, pour que les contours ne grossissent pas les routes
      let trouve = INCONNU; // classe trouvée chez un voisin
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const xx = x + dx; const yy = y + dy; // voisin
        if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue; // hors tuile
        const c = cls[yy * n + xx]; // sa classe
        if (c === INCONNU) continue; // inconnu aussi
        if (trouve === INCONNU || (trouve === ROUTE && c !== ROUTE)) trouve = c; // garde un sol de préférence
      }
      suite[i] = trouve; // remplit
    }
    cls.set(suite); // adopte
  }
  for (let i = 0; i < n * n; i++) if (cls[i] === INCONNU) cls[i] = CLASSES.indexOf('terre'); // reste : terre
  return cls;
}

// Adoucit une image RGBA 256 × 256 (moyenne pondérée 1-2-1 en largeur puis en hauteur) : les bords deviennent fondus, comme peints.
export function adoucir(px: Uint8ClampedArray): Uint8ClampedArray {
  const n = 256; // côté
  const tmp = new Float32Array(n * n * 3); // résultat de la première passe
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const xm = Math.max(0, x - 1); const xp = Math.min(n - 1, x + 1); // voisins de gauche et de droite
    for (let c = 0; c < 3; c++) tmp[(y * n + x) * 3 + c] = (px[(y * n + xm) * 4 + c] + 2 * px[(y * n + x) * 4 + c] + px[(y * n + xp) * 4 + c]) / 4; // passe horizontale
  }
  const sortie = new Uint8ClampedArray(n * n * 4); // image adoucie
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const ym = Math.max(0, y - 1); const yp = Math.min(n - 1, y + 1); // voisins du haut et du bas
    for (let c = 0; c < 3; c++) sortie[(y * n + x) * 4 + c] = (tmp[(ym * n + x) * 3 + c] + 2 * tmp[(y * n + x) * 3 + c] + tmp[(yp * n + x) * 3 + c]) / 4; // passe verticale
    sortie[(y * n + x) * 4 + 3] = 255; // opaque
  }
  return sortie;
}

// Pixels RGBA du sol redessiné d'une tuile (couleurs unies, bords adoucis).
export function styliser(pixels: Uint8ClampedArray): Uint8ClampedArray {
  const cls = classesTuile(pixels); // classes
  const sortie = new Uint8ClampedArray(256 * 256 * 4); // image redessinée
  for (let i = 0; i < cls.length; i++) {
    const c = COULEURS_SOL[cls[i]]; // couleur de la classe
    sortie[i * 4] = c[0]; sortie[i * 4 + 1] = c[1]; sortie[i * 4 + 2] = c[2]; sortie[i * 4 + 3] = 255; // opaque
  }
  return adoucir(adoucir(sortie)); // deux passes : fondu plus doux
}
