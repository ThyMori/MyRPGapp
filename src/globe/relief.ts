// Logique pure du relief (sans DOM ni réseau) : altitudes lues dans les tuiles « Terrarium » (couleurs = mètres).
import { colonne, ligne } from './tuiles'; // position fractionnaire d'une tuile

export const TAILLE = 256; // pixels d'une tuile
export const SOURCE_RELIEF = (z: number, x: number, y: number): string => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`; // adresse d'une tuile (domaine public / données libres, voir README)

// Altitude en mètres codée dans un pixel Terrarium.
export function decoderAltitude(r: number, g: number, b: number): number {
  return r * 256 + g + b / 256 - 32768; // formule Terrarium
}

export interface GrilleRelief {
  z: number; // niveau des tuiles
  x0: number; // première colonne de tuile
  y0: number; // première ligne de tuile
  n: number; // tuiles par côté
  alt: Float32Array; // altitudes (n × 256)², NaN = pas encore reçu
}

// Grille vide pour une fenêtre de n × n tuiles.
export function creerGrille(z: number, x0: number, y0: number, n: number): GrilleRelief {
  const alt = new Float32Array(n * TAILLE * n * TAILLE).fill(NaN); // rien de connu
  return { z, x0, y0, n, alt };
}

// Range les pixels (RGBA) d'une tuile reçue.
export function poserTuileRelief(g: GrilleRelief, x: number, y: number, pixels: Uint8ClampedArray): void {
  const lx = x - g.x0; const ly = y - g.y0; // place dans la fenêtre
  if (lx < 0 || ly < 0 || lx >= g.n || ly >= g.n) return; // hors fenêtre
  const largeur = g.n * TAILLE; // largeur de la grille en pixels
  for (let py = 0; py < TAILLE; py++) for (let px = 0; px < TAILLE; px++) {
    const i = (py * TAILLE + px) * 4; // pixel de la tuile
    g.alt[(ly * TAILLE + py) * largeur + lx * TAILLE + px] = decoderAltitude(pixels[i], pixels[i + 1], pixels[i + 2]); // altitude
  }
}

// Altitude en mètres d'un point (interpolation entre les quatre pixels voisins) ; 0 si la zone n'est pas encore reçue.
export function altitudeA(g: GrilleRelief | null, lonDeg: number, latDeg: number): number {
  if (!g) return 0; // pas de relief
  const largeur = g.n * TAILLE; // largeur en pixels
  const fx = (colonne(lonDeg, g.z) - g.x0) * TAILLE - 0.5; // position en pixels (centre du pixel)
  const fy = (ligne(latDeg, g.z) - g.y0) * TAILLE - 0.5;
  if (fx < 0 || fy < 0 || fx >= largeur - 1 || fy >= largeur - 1) return 0; // hors grille
  const ix = Math.floor(fx); const iy = Math.floor(fy); // pixel en haut à gauche
  const tx = fx - ix; const ty = fy - iy; // part restante
  const a = g.alt[iy * largeur + ix]; const b = g.alt[iy * largeur + ix + 1]; // ligne du haut
  const c = g.alt[(iy + 1) * largeur + ix]; const d = g.alt[(iy + 1) * largeur + ix + 1]; // ligne du bas
  if (isNaN(a) || isNaN(b) || isNaN(c) || isNaN(d)) return 0; // tuile pas encore là
  return a * (1 - tx) * (1 - ty) + b * tx * (1 - ty) + c * (1 - tx) * ty + d * tx * ty; // mélange
}

// Tuiles de la fenêtre n × n centrée sur un point (bornée au monde).
export function fenetreRelief(lonDeg: number, latDeg: number, z: number, n = 3): GrilleRelief {
  const total = 2 ** z; // tuiles par côté
  const nn = Math.min(n, total); // pas plus que le monde
  const x0 = Math.min(total - nn, Math.max(0, Math.floor(colonne(lonDeg, z)) - Math.floor(nn / 2))); // première colonne
  const y0 = Math.min(total - nn, Math.max(0, Math.floor(ligne(latDeg, z)) - Math.floor(nn / 2))); // première ligne
  return creerGrille(z, x0, y0, nn);
}
