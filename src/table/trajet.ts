// Trajet d'un voyage dessiné sur une carte à grille hexagonale. Pur, sans DOM, sérialisable.
// Les points sont en LARGEURS D'IMAGE (largeur = 1), comme la mesure. Le réseau d'hexagones est le même que celui que dessine `cheminHexagones` (grilleCarte.ts).
import { MAX_HEXAGONES, type GrilleCarte } from './grilleCarte'; // réglage de la grille
import { HEX_COLONNES, HEX_LIGNES, HEX_TOTAL, centreHexagone } from '../pj/voyage'; // grille de la fiche

export interface Pt { x: number; y: number } // point (largeurs d'image)
export interface Cellule { c: number; r: number } // un hexagone : colonne et rangée dans le réseau de la carte
export type Disposition = 'odd-r' | 'odd-q'; // rangées impaires décalées (pointe en haut) ou colonnes impaires décalées (côté plat en haut)

// Le réseau d'hexagones d'une carte (mêmes formules que le dessin de la grille).
export interface Reseau { t: number; R: number; plat: boolean; pasX: number; pasY: number; ox: number; oy: number }
export function reseau(ratio: number, g: GrilleCarte): Reseau {
  const r = Number.isFinite(ratio) && ratio > 0 ? ratio : 1; // ratio sûr
  const hauteur = 1 / r; // hauteur de la carte
  const t = Math.max(g.taille, Math.sqrt(hauteur / (MAX_HEXAGONES * (Math.sqrt(3) / 2)))); // taille agrandie si trop d'hexagones (comme le dessin)
  const R = t / Math.sqrt(3); // rayon
  const plat = g.orientation === 'ns'; // côté plat en haut ?
  const periodeX = plat ? 3 * R : t; const periodeY = plat ? t : 3 * R; // périodes du motif
  return { t, R, plat, pasX: plat ? 1.5 * R : t, pasY: plat ? t : 1.5 * R, ox: g.dx * periodeX - periodeX, oy: g.dy * periodeY - periodeY };
}

export const dispositionDe = (n: Reseau): Disposition => (n.plat ? 'odd-q' : 'odd-r'); // décalage du réseau

// Centre d'un hexagone du réseau.
export function centreCellule(n: Reseau, k: Cellule): Pt {
  return { x: n.ox + k.c * n.pasX + (!n.plat && (k.r & 1) === 1 ? n.t / 2 : 0), y: n.oy + k.r * n.pasY + (n.plat && (k.c & 1) === 1 ? n.t / 2 : 0) };
}

// L'hexagone le plus proche d'un point.
export function celluleDuPoint(n: Reseau, p: Pt): Cellule {
  const c0 = Math.round((p.x - n.ox) / n.pasX); const r0 = Math.round((p.y - n.oy) / n.pasY); // case approchée
  let meilleur: Cellule = { c: c0, r: r0 }; let dmin = Infinity;
  for (let dc = -2; dc <= 2; dc++) for (let dr = -2; dr <= 2; dr++) {
    const k = { c: c0 + dc, r: r0 + dr }; const q = centreCellule(n, k); const d = (q.x - p.x) ** 2 + (q.y - p.y) ** 2;
    if (d < dmin) { dmin = d; meilleur = k; } // plus proche
  }
  return meilleur;
}

interface Cube { x: number; y: number; z: number }
function versCube(k: Cellule, d: Disposition): Cube {
  const q = d === 'odd-r' ? k.c - (k.r - (k.r & 1)) / 2 : k.c; const r = d === 'odd-r' ? k.r : k.r - (k.c - (k.c & 1)) / 2;
  return { x: q, z: r, y: -q - r };
}
function depuisCube(u: Cube, d: Disposition): Cellule {
  return d === 'odd-r' ? { c: u.x + (u.z - (u.z & 1)) / 2, r: u.z } : { c: u.x, r: u.z + (u.x - (u.x & 1)) / 2 };
}
function arrondiCube(x: number, y: number, z: number): Cube {
  let rx = Math.round(x), ry = Math.round(y), rz = Math.round(z);
  const dx = Math.abs(rx - x), dy = Math.abs(ry - y), dz = Math.abs(rz - z);
  if (dx > dy && dx > dz) rx = -ry - rz; else if (dy > dz) ry = -rx - rz; else rz = -rx - ry; // on corrige la plus grande erreur
  return { x: rx + 0, y: ry + 0, z: rz + 0 };
}

// Nombre de pas entre deux hexagones.
export function distanceCellules(a: Cellule, b: Cellule, d: Disposition): number {
  const u = versCube(a, d), v = versCube(b, d);
  return Math.max(Math.abs(u.x - v.x), Math.abs(u.y - v.y), Math.abs(u.z - v.z));
}

// Chemin d'hexagones voisins de a à b (a et b compris).
export function ligneCellules(a: Cellule, b: Cellule, d: Disposition): Cellule[] {
  const u = versCube(a, d), v = versCube(b, d); const n = distanceCellules(a, b, d); const res: Cellule[] = [];
  for (let i = 0; i <= n; i++) { const t = n === 0 ? 0 : i / n; res.push(depuisCube(arrondiCube(u.x + (v.x - u.x) * t + 1e-6, u.y + (v.y - u.y) * t + 2e-6, u.z + (v.z - u.z) * t - 3e-6), d)); }
  return res;
}

// Trajet complet : les étapes reliées par des hexagones voisins.
export function trajetDesEtapes(etapes: readonly Cellule[], d: Disposition): Cellule[] {
  const res: Cellule[] = [];
  etapes.forEach((e, i) => { if (i === 0) { res.push(e); return; } for (const k of ligneCellules(etapes[i - 1], e, d).slice(1)) res.push(k); });
  return res;
}

// Ajoute une étape (même hexagone que la précédente : ignoré) ; plafond de 200 étapes.
export function ajouterEtape(etapes: readonly Cellule[], k: Cellule): Cellule[] {
  const der = etapes[etapes.length - 1];
  if ((der && der.c === k.c && der.r === k.r) || etapes.length >= 200) return [...etapes];
  return [...etapes, k];
}

// Distance du trajet en nombre de pas d'hexagone (un pas = « 1 hexagone = echelle unité »).
export const pasDuTrajet = (trajet: readonly Cellule[]): number => Math.max(0, trajet.length - 1);

// Les hexagones de la FICHE (grille 20 × 13) qui reprennent la forme du trajet : le tracé est ramené à la taille de la feuille (jamais agrandi), centré, puis relié par des hexagones voisins.
// Rend les indices dans l'ordre du parcours, sans doublon.
export function itineraireDeFiche(centres: readonly Pt[], pasCarte: number): number[] {
  if (centres.length === 0 || !(pasCarte > 0)) return [];
  const L = Math.sqrt(3); const k = L / pasCarte; // une distance entre centres de la carte vaut un pas de la feuille
  const xs = centres.map((p) => p.x * k), ys = centres.map((p) => p.y * k);
  const minx = Math.min(...xs), maxx = Math.max(...xs), miny = Math.min(...ys), maxy = Math.max(...ys);
  const bw = maxx - minx, bh = maxy - miny; // taille du tracé (unités de la feuille, rayon 1)
  const s = Math.min(1, bw > 0 ? (19.5 * L) / bw : 1, bh > 0 ? 18 / bh : 1); // ramené à la feuille si trop grand
  const cx = (0.5 * L + 20 * L) / 2, cy = 10; // centre des hexagones de la feuille
  const centresFeuille = Array.from({ length: HEX_TOTAL }, (_, i) => centreHexagone(i, 1));
  const proche = (x: number, y: number): number => { let m = 0, dm = Infinity; centresFeuille.forEach((q, i) => { const d = (q.x - x) ** 2 + (q.y - y) ** 2; if (d < dm) { dm = d; m = i; } }); return m; };
  const cases = centres.map((_, i) => proche(cx + (xs[i] - (minx + maxx) / 2) * s, cy + (ys[i] - (miny + maxy) / 2) * s));
  const res: number[] = [];
  const poser = (i: number): void => { if (!res.includes(i) && res.length < HEX_TOTAL) res.push(i); };
  const cell = (i: number): Cellule => ({ c: i % HEX_COLONNES, r: Math.floor(i / HEX_COLONNES) });
  cases.forEach((i, n) => {
    if (n === 0) { poser(i); return; }
    for (const q of ligneCellules(cell(cases[n - 1]), cell(i), 'odd-r')) if (q.c >= 0 && q.c < HEX_COLONNES && q.r >= 0 && q.r < HEX_LIGNES) poser(q.r * HEX_COLONNES + q.c);
  });
  return res;
}
