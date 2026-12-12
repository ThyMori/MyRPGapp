// Logique pure du sol redessiné (sans DOM ni réseau) : une tuile OpenStreetMap est relue pixel par pixel
// et redessinée en couleurs unies, sans texte ni contours. Routes et cours d'eau restent à leur vraie place.
import { CLASSES, classer } from './terrainHexa'; // types de sol et reconnaissance des couleurs
import { EPOQUE_ACTUELLE, type Epoque } from './epoque'; // ce qui existe selon la date

const ROUTE = CLASSES.length; // numéro de la classe « route importante »
const ROUTE_MINEURE = CLASSES.length + 1; // numéro de la classe « petite route »
const INCONNU = -1; // pixel sans classe (texte, contour…)

// Couleurs des routes de la carte standard : blanc (rues), jaune (secondaires), orange (principales), rose (autoroutes)…
const ROUTES_MAJEURES: [number, number, number][] = [[247, 250, 191], [252, 214, 164], [249, 178, 156], [232, 146, 162]]; // jaune, orange, saumon, rose
const ROUTES_MINEURES: [number, number, number][] = [[255, 255, 255], [220, 220, 220], [253, 253, 253]]; // rues et petites routes (blanc, gris clair)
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
  [240, 226, 176], // route importante
  [244, 238, 218], // petite route
];

// Classe d'un pixel : un sol, la route, ou INCONNU.
function classePixel(r: number, g: number, b: number): number {
  const k = classer(r, g, b); // sol reconnu ?
  if (k >= 0) return k; // oui
  for (const c of ROUTES_MAJEURES) if ((r - c[0]) ** 2 + (g - c[1]) ** 2 + (b - c[2]) ** 2 < ECART_ROUTE * ECART_ROUTE) return ROUTE; // une route importante
  for (const c of ROUTES_MINEURES) if ((r - c[0]) ** 2 + (g - c[1]) ** 2 + (b - c[2]) ** 2 < ECART_ROUTE * ECART_ROUTE) return ROUTE_MINEURE; // une petite route
  return INCONNU; // texte, contour, symbole
}

// Ce que l'époque change : champs, vignes, bâti et prairies deviennent forêt ou prairie, par grandes plaques (bruit en coordonnées du monde : continu d'une tuile à l'autre).
function appliquerEpoque(cls: Int8Array, z: number, x: number, y: number, e: Epoque): void {
  if (e.bati >= 1 && e.cultures >= 1) return; // aujourd'hui : rien à changer
  const foret = CLASSES.indexOf('foret'); const prairie = CLASSES.indexOf('prairie'); // sols de remplacement
  const champs = CLASSES.indexOf('champs'); const vigne = CLASSES.indexOf('vigne'); const urbain = CLASSES.indexOf('urbain'); // sols concernés
  for (let py = 0; py < 256; py++) for (let px = 0; px < 256; px++) {
    const i = py * 256 + px; // pixel
    const c = cls[i]; // sa classe
    const echelle = 2 ** (13 - z); // ramène tous les niveaux à celui des tuiles de 13 : les plaques sont les mêmes pour le sol et pour les objets
    const gx = (x * 256 + px) * echelle; const gy = (y * 256 + py) * echelle; // position dans le monde
    if (c === champs || c === vigne) {
      if (bruit(gx / 55, gy / 55, 21) > e.cultures) cls[i] = bruit(gx / 80, gy / 80, 22) < 0.65 ? foret : prairie; // cultures pas encore là : forêt ou friche
    } else if (c === urbain) {
      if (bruit(gx / 18, gy / 18, 23) > e.bati) cls[i] = bruit(gx / 60, gy / 60, 22) < 0.55 ? foret : prairie; // bâti pas encore là
    } else if (c === prairie && e.cultures < 0.9) {
      if (bruit(gx / 70, gy / 70, 24) > 0.35 + 0.65 * e.cultures) cls[i] = foret; // avant l'agriculture, la forêt gagne les prairies
    }
  }
}

// Classes d'une tuile 256 × 256 (RGBA), les pixels inconnus étant remplis par leurs voisins (3 passes), puis par « terre ».
export function classesTuile(pixels: Uint8ClampedArray, z = 13, x = 0, y = 0, e: Epoque = EPOQUE_ACTUELLE): Int8Array {
  const n = 256; // côté de la tuile
  const cls = new Int8Array(n * n); // classe de chaque pixel
  for (let i = 0; i < n * n; i++) {
    let c = pixels[i * 4 + 3] < 200 ? INCONNU : classePixel(pixels[i * 4], pixels[i * 4 + 1], pixels[i * 4 + 2]); // classe du pixel
    if ((c === ROUTE && !e.routesMajeures) || (c === ROUTE_MINEURE && !e.routesMineures)) c = INCONNU; // route qui n'existe pas encore (ou plus) : effacée, les voisins la remplaceront
    cls[i] = c;
  }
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
        if (trouve === INCONNU || ((trouve === ROUTE || trouve === ROUTE_MINEURE) && c !== ROUTE && c !== ROUTE_MINEURE)) trouve = c; // garde un sol de préférence
      }
      suite[i] = trouve; // remplit
    }
    cls.set(suite); // adopte
  }
  for (let i = 0; i < n * n; i++) if (cls[i] === INCONNU) cls[i] = CLASSES.indexOf('terre'); // reste : terre
  appliquerEpoque(cls, z, x, y, e); // ce qui n'existait pas encore (ou plus) disparaît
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

// Couleurs selon le climat : taïga sombre et froide, pays méditerranéens secs et dorés, tropiques vifs, toundra grise.
function appliquerBiome(nom: string, biome: Epoque['biome'], c: [number, number, number]): [number, number, number] {
  if (nom !== 'foret' && nom !== 'prairie' && nom !== 'lande' && nom !== 'champs' && nom !== 'terre') return c; // eau, bâti, roche… : inchangés
  let [r, g, b] = c;
  switch (biome) {
    case 'taiga':
      if (nom === 'foret') { r *= 0.85; g *= 0.95; b *= 1.1; } else { r *= 0.92; g *= 0.96; b *= 0.98; } // verts sombres et bleutés
      break;
    case 'mediterraneen':
      if (nom === 'foret') { r *= 1.08; g *= 1.0; b *= 0.82; } else if (nom !== 'champs') { r *= 1.18; g *= 1.04; b *= 0.72; } else { r *= 1.05; g *= 0.98; b *= 0.85; } // olive, herbe sèche, terres ocre
      break;
    case 'subtropical': case 'tropical':
      if (nom === 'foret' || nom === 'prairie') { r *= 0.85; g *= 1.12; b *= 0.9; } // verts vifs
      break;
    case 'polaire': { // toundra : lichens et mousses grises
      const t = nom === 'terre' ? 0.3 : 0.65;
      r += (150 - r) * t; g += (148 - g) * t; b += (125 - b) * t;
      break;
    }
    default: break; // tempéré : couleurs de base
  }
  return [r, g, b];
}

// Couleur d'un pixel avec sa texture : (gx, gy) = position du pixel dans le monde (au niveau de la tuile), pour que les motifs se raccordent d'une tuile à l'autre.
export function texturer(classe: number, base: [number, number, number], gx: number, gy: number, e: Epoque = EPOQUE_ACTUELLE): [number, number, number] {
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
  // Saison : en hiver la végétation est brune et pâle, en automne elle rousse, en été sèche un peu (herbe et champs).
  const nom = CLASSES[classe]; // sol
  [r, g, b] = appliquerBiome(nom ?? '', e.biome, [r, g, b]); // climat du lieu
  if (nom === 'foret' || nom === 'prairie' || nom === 'lande' || nom === 'vigne') {
    const hiver = 1 - e.feuillage; // 0 en été, 1 en hiver
    r += (nom === 'foret' ? 95 - r : 150 - r) * hiver * 0.55; g += (nom === 'foret' ? 80 - g : 138 - g) * hiver * 0.55; b += (nom === 'foret' ? 58 - b : 96 - b) * hiver * 0.55; // vers le brun
    r += (190 - r) * e.automne * 0.45; g += (105 - g) * e.automne * 0.45; b += (40 - b) * e.automne * 0.45; // vers l'orangé
  } else if (nom === 'champs') {
    const hiver = 1 - e.feuillage; // 0 en été, 1 en hiver
    r += (120 - r) * hiver * 0.4; g += (96 - g) * hiver * 0.4; b += (70 - b) * hiver * 0.4; // terre nue
  }
  return [Math.min(255, r * k), Math.min(255, g * k), Math.min(255, b * k)]; // couleur finale
}

// Pixels RGBA du sol redessiné d'une tuile (niveau z, colonne x, ligne y, époque) et masque de l'eau (rouge = part d'eau, de 0 à 255,
// adoucie sur les rives) : les couleurs de base sont adoucies (bords fondus), puis chaque sol reçoit sa texture.
export function styliserAvecEau(pixels: Uint8ClampedArray, z = 13, x = 0, y = 0, e: Epoque = EPOQUE_ACTUELLE): { couleur: Uint8ClampedArray; eau: Uint8ClampedArray } {
  const cls = classesTuile(pixels, z, x, y, e); // classes (selon l'époque)
  const base = new Uint8ClampedArray(256 * 256 * 4); // couleurs de base
  const masque = new Uint8ClampedArray(256 * 256 * 4); // masque de l'eau
  const eau = CLASSES.indexOf('eau'); // numéro de la classe eau
  for (let i = 0; i < cls.length; i++) {
    const c = COULEURS_SOL[cls[i]]; // couleur de la classe
    base[i * 4] = c[0]; base[i * 4 + 1] = c[1]; base[i * 4 + 2] = c[2]; base[i * 4 + 3] = 255; // opaque
    const m = cls[i] === eau ? 255 : 0; // eau ou non
    masque[i * 4] = m; masque[i * 4 + 1] = m; masque[i * 4 + 2] = m; masque[i * 4 + 3] = 255;
  }
  const fondu = adoucir(adoucir(base)); // transitions douces entre les sols
  const eauDouce = adoucir(adoucir(adoucir(masque))); // rives de l'eau en dégradé
  const sortie = new Uint8ClampedArray(256 * 256 * 4); // image finale
  for (let py = 0; py < 256; py++) for (let px = 0; px < 256; px++) {
    const i = py * 256 + px; // pixel
    // la texture est celle du sol dominant ; près des limites elle pèse moitié moins
    const t = texturer(cls[i], [fondu[i * 4], fondu[i * 4 + 1], fondu[i * 4 + 2]], x * 256 + px, y * 256 + py, e); // couleur texturée
    const fond = COULEURS_SOL[cls[i]]; // couleur de base du sol
    const proche = Math.abs(fondu[i * 4] - fond[0]) + Math.abs(fondu[i * 4 + 1] - fond[1]) + Math.abs(fondu[i * 4 + 2] - fond[2]) < 30; // loin des limites ?
    const m = proche ? 1 : 0.5;
    sortie[i * 4] = fondu[i * 4] * (1 - m) + t[0] * m;
    sortie[i * 4 + 1] = fondu[i * 4 + 1] * (1 - m) + t[1] * m;
    sortie[i * 4 + 2] = fondu[i * 4 + 2] * (1 - m) + t[2] * m;
    sortie[i * 4 + 3] = 255;
  }
  return { couleur: sortie, eau: eauDouce };
}

// Pixels RGBA du sol redessiné d'une tuile (sans le masque de l'eau).
export function styliser(pixels: Uint8ClampedArray, z = 13, x = 0, y = 0, e: Epoque = EPOQUE_ACTUELLE): Uint8ClampedArray {
  return styliserAvecEau(pixels, z, x, y, e).couleur; // la couleur seulement
}
