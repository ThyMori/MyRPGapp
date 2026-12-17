// Lit les couleurs d'un dé dans les variables CSS de son élément (--de-corps, --de-encre, voir table.css) : aucune couleur codée en dur ici.
import type { Rgb } from './matieres'; // couleurs

// Une couleur CSS quelconque (hsl, rgb, hex…) en RVB 0-255, grâce à un canevas d'un pixel.
function cssVersRgb255(css: string): [number, number, number] {
  const c = document.createElement('canvas'); c.width = c.height = 1;
  const x = c.getContext('2d', { willReadFrequently: true }); if (!x) return [128, 128, 128];
  x.fillStyle = '#808080'; x.fillStyle = css; x.fillRect(0, 0, 1, 1); // repli gris si la couleur est invalide
  const d = x.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]];
}

// Couleurs du dé porté par `el` : corps (0-1) et encre (texte CSS rgb()).
export function couleursDe(el: Element): { corps: Rgb; encre: string } {
  const st = getComputedStyle(el);
  const [r, g, b] = cssVersRgb255(st.getPropertyValue('--de-corps').trim() || '#222');
  const [er, eg, eb] = cssVersRgb255(st.getPropertyValue('--de-encre').trim() || '#eee');
  return { corps: [r / 255, g / 255, b / 255], encre: `rgb(${er}, ${eg}, ${eb})` };
}

// Nombre stable tiré d'un identifiant (varie le motif d'un jet à l'autre).
export function grainePourId(id: string): number {
  let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return (h % 1000) / 100;
}
