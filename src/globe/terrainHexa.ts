// Logique pure du résumé de chaque hexagone (sans DOM ni réseau) : les couleurs d'une tuile OpenStreetMap
// sont classées (forêt, champs, eau…) et comptées par case ; la moyenne donne les pictogrammes à dessiner.
import { hexaDe, type Hexa } from './hexa'; // cases du globe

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

export type Comptes = Map<string, number[]>; // clé de case → nombre de pixels par classe

// Clé d'une case.
export function cle(h: Hexa): string {
  return `${h.ligne},${h.colonne}`; // « ligne,colonne »
}

// Longitude et latitude (degrés) du point (px, py) de la tuile (z, x, y) ; px et py vont de 0 à 256.
export function pointTuile(z: number, x: number, y: number, px: number, py: number): { lon: number; lat: number } {
  const n = 2 ** z; // tuiles par côté
  const lon = ((x + px / 256) / n) * 360 - 180; // longitude
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + py / 256)) / n))) * 180) / Math.PI; // latitude
  return { lon, lat };
}

// Ajoute aux comptes les pixels d'une tuile (RGBA, 256 × 256) : un pixel sur `pas`. Renvoie les cases touchées.
export function ajouterTuile(comptes: Comptes, pixels: Uint8ClampedArray, z: number, x: number, y: number, pas = 4): Hexa[] {
  const touchees = new Map<string, Hexa>(); // cases qui ont reçu des pixels
  for (let py = 0; py < 256; py += pas) {
    for (let px = 0; px < 256; px += pas) {
      const i = (py * 256 + px) * 4; // place du pixel
      if (pixels[i + 3] < 200) continue; // transparent : ignoré
      const k = classer(pixels[i], pixels[i + 1], pixels[i + 2]); // classe du pixel
      if (k < 0) continue; // route, texte… : ignoré
      const p = pointTuile(z, x, y, px + pas / 2, py + pas / 2); // sa position
      const h = hexaDe(p.lon, p.lat); // sa case
      const c = cle(h); // clé de la case
      let tab = comptes.get(c); // compteurs de la case
      if (!tab) { tab = new Array(CLASSES.length).fill(0); comptes.set(c, tab); } // première fois
      tab[k]++; // un pixel de plus
      touchees.set(c, h); // note la case
    }
  }
  return [...touchees.values()];
}

export interface Resume {
  principal: Classe; // sol dominant (ou « terre » si rien de marqué)
  partPrincipal: number; // sa part, de 0 à 1
  secondaire: Classe | null; // deuxième sol, s'il pèse assez
  partSecondaire: number; // sa part
}

const PART_MIN = 0.15; // part minimale pour être montré par un pictogramme
const MIN_PIXELS = 12; // en dessous, la case est trop peu renseignée

// Moyenne d'une case : le sol dominant et, s'il pèse assez, un deuxième. null si trop peu de pixels.
export function resumer(tab: number[]): Resume | null {
  const total = tab.reduce((a, b) => a + b, 0); // pixels comptés
  if (total < MIN_PIXELS) return null; // pas assez d'information
  const ordre = CLASSES.map((c, i) => ({ c, part: tab[i] / total })).filter((o) => o.c !== 'terre').sort((p, q) => q.part - p.part); // sols marqués, du plus au moins présent
  const [a, b] = ordre; // les deux premiers
  if (a.part < PART_MIN) return { principal: 'terre', partPrincipal: 1 - ordre.reduce((s, o) => s + o.part, 0), secondaire: null, partSecondaire: 0 }; // rien de marqué
  return { principal: a.c, partPrincipal: a.part, secondaire: b.part >= PART_MIN ? b.c : null, partSecondaire: b.part >= PART_MIN ? b.part : 0 };
}

// Écriture courte d'un résumé pour le garder sur l'appareil : « classe:pourcent,classe:pourcent ».
export function coder(r: Resume): string {
  return `${CLASSES.indexOf(r.principal)}:${Math.round(r.partPrincipal * 100)}${r.secondaire ? `,${CLASSES.indexOf(r.secondaire)}:${Math.round(r.partSecondaire * 100)}` : ''}`; // codes numériques
}

// Relit un résumé écrit par coder ; null si le texte est invalide.
export function decoder(s: string): Resume | null {
  const parties = s.split(',').map((t) => t.split(':').map(Number)); // [[classe, %], …]
  const [a, b] = parties; // principal, secondaire
  if (!a || a.length !== 2 || !CLASSES[a[0]] || !isFinite(a[1])) return null; // invalide
  const sec = b && b.length === 2 && CLASSES[b[0]] ? { c: CLASSES[b[0]], p: b[1] / 100 } : null; // deuxième sol
  return { principal: CLASSES[a[0]], partPrincipal: a[1] / 100, secondaire: sec ? sec.c : null, partSecondaire: sec ? sec.p : 0 };
}
