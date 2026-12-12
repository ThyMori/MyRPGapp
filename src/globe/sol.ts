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

// Nombre pseudo-aléatoire stable (0 à 1) pour une case entière.
function hash(ix: number, iy: number, grain: number): number {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(grain, 2147483647); // mélange
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// Bruit doux (0 à 1) : interpolation entre valeurs au hasard aux coins d'une grille.
export function bruit(x: number, y: number, grain: number): number {
  const ix = Math.floor(x); const iy = Math.floor(y); // case
  const fx = x - ix; const fy = y - iy; // position dans la case
  const u = fx * fx * (3 - 2 * fx); const v = fy * fy * (3 - 2 * fy); // lissage
  const a = hash(ix, iy, grain); const b = hash(ix + 1, iy, grain); // coins du haut
  const c = hash(ix, iy + 1, grain); const d = hash(ix + 1, iy + 1, grain); // coins du bas
  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v; // mélange
}

// Bruit à plusieurs échelles (0 à 1).
function fbm(x: number, y: number, grain: number): number {
  return (bruit(x, y, grain) * 4 + bruit(x * 2.1, y * 2.1, grain + 7) * 2 + bruit(x * 4.3, y * 4.3, grain + 13)) / 7; // trois échelles
}

// Teintes de parcelles de champs (or, paille, vert tendre, terre labourée).
const PARCELLES: [number, number, number][] = [[214, 190, 96], [190, 170, 90], [150, 172, 82], [160, 124, 84], [226, 208, 128]];

// Couleur d'un pixel avec sa texture : (gx, gy) = position du pixel dans le monde (au niveau de la tuile), pour que les motifs se raccordent d'une tuile à l'autre.
export function texturer(classe: number, base: [number, number, number], gx: number, gy: number): [number, number, number] {
  const n1 = fbm(gx / 7, gy / 7, 1); // grandes taches
  const n2 = bruit(gx / 1.7, gy / 1.7, 2); // grain fin
  let [r, g, b] = base; // couleur de départ
  let k = 1; // facteur de luminosité
  switch (CLASSES[classe] ?? 'route') {
    case 'foret': // canopée : taches sombres et claires, ombres des arbres
      k = 0.72 + 0.5 * n1 + (n2 > 0.72 ? -0.28 : n2 < 0.22 ? 0.18 : 0);
      g *= 1 + 0.12 * (n1 - 0.5); // un peu plus vert ou plus jaune
      break;
    case 'prairie': // herbe : taches douces et brins clairs
      k = 0.88 + 0.28 * n1 + (n2 > 0.8 ? 0.1 : 0);
      break;
    case 'champs': { // parcelles aux teintes différentes, avec des sillons
      const gauchi = fbm(gx / 31, gy / 31, 5); // déforme les limites des parcelles
      const id = Math.floor((gx + gauchi * 40) / 44) * 7919 + Math.floor((gy + gauchi * 40) / 44) * 104729; // numéro de parcelle
      const teinte = PARCELLES[Math.floor(hash(id, id >> 3, 9) * PARCELLES.length)]; // sa teinte
      [r, g, b] = teinte;
      const ang = Math.floor(hash(id, 3, 11) * 4) * (Math.PI / 4); // sens des sillons
      const phase = (gx * Math.cos(ang) + gy * Math.sin(ang)) / 2.6; // position le long des sillons
      k = 0.94 + 0.1 * Math.sin(phase * Math.PI * 2) + 0.08 * (n2 - 0.5);
      break;
    }
    case 'vigne': { // rangs de vigne sur sol clair
      const rang = Math.sin(((gx + gy * 0.35) / 3.2) * Math.PI * 2); // rangs légèrement penchés
      if (rang > 0.2) { r = 96; g = 128; b = 52; k = 0.9 + 0.2 * n2; } // feuillage
      else { r = 176; g = 150; b = 104; k = 0.9 + 0.15 * n1; } // sol entre les rangs
      break;
    }
    case 'eau': // reflets et petites vagues
      k = 0.9 + 0.14 * n1 + 0.06 * Math.sin((gx * 0.7 + n1 * 9) * 1.3);
      break;
    case 'urbain': { // toits et cours : petits carreaux
      const toit = hash(Math.floor(gx / 3), Math.floor(gy / 3), 4); // un carreau de 3 pixels
      if (toit > 0.72) { r = 168; g = 92; b = 72; } // toit rouge
      else if (toit > 0.5) { r = 120; g = 116; b = 118; } // toit gris
      k = 0.9 + 0.2 * n2;
      break;
    }
    case 'lande': // bruyère et ajoncs
      k = 0.8 + 0.4 * n1 + 0.15 * (n2 - 0.5);
      r *= 0.9 + 0.2 * n2; // un peu de violet
      break;
    case 'sable': // grains
      k = 0.94 + 0.12 * n2 + 0.06 * n1;
      break;
    case 'roche': // pierre : grandes taches contrastées
      k = 0.7 + 0.6 * n1 + 0.1 * (n2 - 0.5);
      break;
    case 'terre': // sol nu
      k = 0.88 + 0.22 * n1 + 0.08 * (n2 - 0.5);
      break;
    default: // route : à peine marquée
      k = 0.97 + 0.06 * n2;
  }
  return [Math.min(255, r * k), Math.min(255, g * k), Math.min(255, b * k)]; // couleur finale
}

// Pixels RGBA du sol redessiné d'une tuile (niveau z, colonne x, ligne y) : couleurs de base adoucies (bords fondus), puis textures propres à chaque sol.
export function styliser(pixels: Uint8ClampedArray, _z = 13, x = 0, y = 0): Uint8ClampedArray {
  const cls = classesTuile(pixels); // classes
  const base = new Uint8ClampedArray(256 * 256 * 4); // couleurs de base
  for (let i = 0; i < cls.length; i++) {
    const c = COULEURS_SOL[cls[i]]; // couleur de la classe
    base[i * 4] = c[0]; base[i * 4 + 1] = c[1]; base[i * 4 + 2] = c[2]; base[i * 4 + 3] = 255; // opaque
  }
  const fondu = adoucir(adoucir(base)); // transitions douces entre les sols
  const sortie = new Uint8ClampedArray(256 * 256 * 4); // image finale
  for (let py = 0; py < 256; py++) for (let px = 0; px < 256; px++) {
    const i = py * 256 + px; // pixel
    // la texture est celle du sol dominant ; on garde le fondu des couleurs de base près des limites en mélangeant
    const t = texturer(cls[i], [fondu[i * 4], fondu[i * 4 + 1], fondu[i * 4 + 2]], x * 256 + px, y * 256 + py); // couleur texturée
    const fond = COULEURS_SOL[cls[i]]; // couleur de base du sol
    const proche = Math.abs(fondu[i * 4] - fond[0]) + Math.abs(fondu[i * 4 + 1] - fond[1]) + Math.abs(fondu[i * 4 + 2] - fond[2]) < 30; // loin des limites ?
    const m = proche ? 1 : 0.5; // près d'une limite, la texture pèse moitié moins
    sortie[i * 4] = fondu[i * 4] * (1 - m) + t[0] * m;
    sortie[i * 4 + 1] = fondu[i * 4 + 1] * (1 - m) + t[1] * m;
    sortie[i * 4 + 2] = fondu[i * 4 + 2] * (1 - m) + t[2] * m;
    sortie[i * 4 + 3] = 255;
  }
  return sortie;
}
