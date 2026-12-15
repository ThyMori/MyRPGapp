// Import de PDF comme carte : calculs purs (reconnaissance, échelle de rendu, numéro de page). Le rendu lui-même est dans src/ui/pdfCarte.ts.
import { COTE_IMAGE_MAX } from './images'; // côté maximal d'une image de carte

export const PDF_OCTETS_MAX = 60_000_000; // un PDF de plus de 60 Mo n'est même pas lu
export const PDF_PIXELS_MAX = 40_000_000; // garde-fou : jamais plus de 40 millions de pixels à dessiner d'un coup

// Vrai si le fichier est un PDF (type MIME, ou à défaut l'extension : certains navigateurs ne donnent pas de type).
export function estPdf(f: { type: string; name: string }): boolean {
  return f.type === 'application/pdf' || (f.type === '' && /\.pdf$/i.test(f.name)); // type connu, ou extension
}

// Vrai si les premiers octets sont ceux d'un PDF (« %PDF- »), même si le fichier a été renommé.
export function signaturePdf(octets: Uint8Array): boolean {
  const sig = [0x25, 0x50, 0x44, 0x46, 0x2d]; // « %PDF- »
  const debut = octets.subarray(0, 1024); // la signature peut suivre quelques octets parasites
  for (let i = 0; i + sig.length <= debut.length; i++) if (sig.every((v, k) => debut[i + k] === v)) return true; // trouvée
  return false; // pas un PDF
}

// Facteur de rendu d'une page de taille (w, h) (en points) pour que son grand côté vaille `cote` pixels.
// Jamais NaN ni infini ; borné pour ne pas dessiner une page géante.
export function echellePdf(w: number, h: number, cote: number = COTE_IMAGE_MAX): number {
  const pw = Number.isFinite(w) && w > 0 ? w : 612; // largeur sûre (lettre US par défaut)
  const ph = Number.isFinite(h) && h > 0 ? h : 792; // hauteur sûre
  let k = cote / Math.max(pw, ph); // le grand côté fait `cote`
  if (pw * k * ph * k > PDF_PIXELS_MAX) k = Math.sqrt(PDF_PIXELS_MAX / (pw * ph)); // trop de pixels : on réduit
  return Math.max(0.05, k); // jamais nul
}

// Numéro de page lu dans une saisie : entier entre 1 et `total`, sinon la page 1 (ou la plus proche).
export function pageChoisie(saisie: string | number, total: number): number {
  const t = Math.max(1, Math.floor(Number.isFinite(total) ? total : 1)); // nombre de pages sûr
  const n = Math.floor(Number(saisie)); // saisie en entier
  if (!Number.isFinite(n)) return 1; // illisible : première page
  return Math.min(t, Math.max(1, n)); // borné
}
