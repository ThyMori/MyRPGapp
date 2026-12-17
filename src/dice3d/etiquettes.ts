// Étiquettes gravées des faces : chiffres et symboles creusés dans le dé. Deux images par face : la couleur (le dessin, un liseré sombre sur la paroi)
// et le relief (« normal map », calculée par engrave.ts) qui fait accrocher la lumière sur les parois du creux.
import { CanvasTexture, SRGBColorSpace } from 'three'; // texture issue d'un canevas
import type { Forme } from '../table/des'; // formes
import { boxBlur, engraveNormals } from './engrave'; // gravure
import { gravure, type Gravure } from './formes'; // ce qu'on grave
import { drawGlyph } from './glyphs'; // symboles

const TAILLE = 256; // côté de l'image, en pixels
const POLICE = '"Source Sans 3", system-ui, sans-serif'; // police des chiffres
const MARGE = 18; // épaisseur de la paroi du creux (pixels)
const FLOU = 2; // flou qui donne sa pente à la paroi
const PROFONDEUR = 5; // inclinaison des parois

// Un numéro de coin d'un d4 (fractions du côté de l'étiquette, y vers le haut).
export interface Coin { x: number; y: number; n: number }

// Dessine le contenu d'une face d'une seule couleur ; grow = épaisseur ajoutée autour du dessin.
function peindre(ctx: CanvasRenderingContext2D, forme: Forme, g: Gravure, couleur: string, grow: number, coins?: Coin[]): void {
  const c = TAILLE / 2;
  ctx.fillStyle = couleur; ctx.strokeStyle = couleur; ctx.lineJoin = 'round'; ctx.lineWidth = grow; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (coins) { // d4 : un numéro dans chaque coin, le pied vers le centre
    ctx.font = `600 62px ${POLICE}`;
    for (const k of coins) {
      ctx.save(); ctx.translate(c + k.x * TAILLE * 0.62, c - k.y * TAILLE * 0.62); ctx.rotate(Math.atan2(k.x, k.y));
      if (grow > 0) ctx.strokeText(String(k.n), 0, 0);
      ctx.fillText(String(k.n), 0, 0); ctx.restore();
    }
    return;
  }
  if (g.glyphe) { drawGlyph(ctx, g.glyphe, c, c, 215, couleur, (grow * 100) / 215); return; } // Œil ou Gandalf
  const tri = forme === 'd8' || forme === 'd20', d10 = forme === 'd10' || forme === 'dizaines' || forme === 'unites', pent = forme === 'd12' || forme === 'd12a';
  const texte = g.texte ?? '';
  let taille = g.petiteRune ? 205 : forme === 'd20' ? 112 : forme === 'd8' ? 135 : d10 ? 150 : pent ? 215 : 235;
  const maxi = forme === 'd20' ? 0.5 : forme === 'd8' ? 0.46 : d10 ? 0.62 : pent ? 0.78 : 0.8;
  ctx.font = `600 ${taille}px ${POLICE}`;
  const l = ctx.measureText(texte).width;
  if (l > maxi * TAILLE) { taille = Math.floor((taille * maxi * TAILLE) / l); ctx.font = `600 ${taille}px ${POLICE}`; }
  const y = c + taille * 0.04 + (g.petiteRune ? 14 : 0) + (tri ? taille * 0.12 : 0);
  if (grow > 0) ctx.strokeText(texte, c, y);
  ctx.fillText(texte, c, y);
  if (g.souligne) { const bas = y + taille * 0.37; ctx.fillRect(c - 52 - grow / 2, bas - grow / 2, 104 + grow, 12 + grow); } // 6 et 9 : un trait pour ne pas les confondre
  if (g.petiteRune) drawGlyph(ctx, 'rune', 206, 56, 70, couleur, (grow * 100) / 70); // le tau du D6 runes, en petit
}

export interface Etiquette { map: CanvasTexture; normal: CanvasTexture }

// Fabrique les textures gravées d'une face (valeur = ce qu'on lit sur la face).
export function fabriquerEtiquette(forme: Forme, valeur: number, encre: string, coins?: Coin[]): Etiquette {
  const canevas = (): [HTMLCanvasElement, CanvasRenderingContext2D] => {
    const c = document.createElement('canvas'); c.width = c.height = TAILLE;
    const x = c.getContext('2d', { willReadFrequently: true }); if (!x) throw new Error('Canevas 2D indisponible');
    return [c, x];
  };
  const g = gravure(forme, valeur);
  // 1. Couleur : un liseré sombre (la paroi du creux), puis le dessin lui-même ; tout le reste est transparent.
  const [cc, xc] = canevas();
  peindre(xc, forme, g, 'rgba(0, 0, 0, 0.42)', MARGE, coins);
  xc.globalCompositeOperation = 'destination-out'; peindre(xc, forme, g, '#000', 0, coins); // on vide le creux : le dessin s'y repeint plein
  xc.globalCompositeOperation = 'source-over'; peindre(xc, forme, g, encre, 0, coins);
  // 2. Profondeur : le dessin en blanc sur noir, flouté pour donner une pente aux parois.
  const [, xm] = canevas(); xm.fillStyle = '#000'; xm.fillRect(0, 0, TAILLE, TAILLE); peindre(xm, forme, g, '#fff', 0, coins);
  const px = xm.getImageData(0, 0, TAILLE, TAILLE).data, prof = new Float32Array(TAILLE * TAILLE);
  for (let i = 0; i < prof.length; i++) prof[i] = px[i * 4] / 255;
  const floue = boxBlur(boxBlur(prof, TAILLE, TAILLE, FLOU), TAILLE, TAILLE, FLOU);
  // 3. Relief : les pentes deviennent des normales.
  const [cr, xr] = canevas(); const img = xr.createImageData(TAILLE, TAILLE); img.data.set(engraveNormals(floue, TAILLE, TAILLE, PROFONDEUR)); xr.putImageData(img, 0, 0);
  const map = new CanvasTexture(cc); map.colorSpace = SRGBColorSpace; map.anisotropy = 4;
  const normal = new CanvasTexture(cr); normal.anisotropy = 4;
  return { map, normal };
}
