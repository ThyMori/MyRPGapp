// Dessin du brouillard (canevas) et fabrication de l'image masquée envoyée au joueur. Le noir est dessiné ici, côté MJ : le joueur ne reçoit que le résultat.
import { estVide, type Brouillard } from '../table/brouillard'; // brouillard (pur)
import { tailleJoueur } from '../table/ecranJoueur'; // taille d'envoi
import type { ObjetCarte } from '../table/objets'; // carte posée

export const MASQUE_COTE = 1024; // largeur du canevas de masque (pixels)

// Taille du canevas de masque pour une image de iw × ih pixels.
export function tailleMasque(iw: number, ih: number): { w: number; h: number } {
  const w = Math.max(1, Math.min(MASQUE_COTE, Math.round(iw))); // largeur
  return { w, h: Math.max(1, Math.round((w * ih) / Math.max(1, iw))) }; // hauteur proportionnelle
}

// Dessine le masque : du noir opaque là où c'est caché, transparent ailleurs.
export function dessinerMasque(ctx: CanvasRenderingContext2D, w: number, h: number, b: Brouillard | undefined): void {
  ctx.globalCompositeOperation = 'source-over'; // mode normal
  ctx.clearRect(0, 0, w, h); // tout transparent
  if (!b) return; // rien de caché
  ctx.fillStyle = '#000'; ctx.strokeStyle = '#000'; // noir pur (le MJ le voit grisé par la transparence du calque)
  if (b.base === 'cache') ctx.fillRect(0, 0, w, h); // tout noir au départ
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; // pinceau rond
  for (const t of b.traits) {
    ctx.globalCompositeOperation = t.m === 'cacher' ? 'source-over' : 'destination-out'; // cacher = noircir, révéler = effacer
    ctx.lineWidth = Math.max(1, t.r * 2 * w); // épaisseur du pinceau
    ctx.beginPath(); // nouveau chemin
    ctx.moveTo(t.p[0] * w, t.p[1] * h); // premier point
    if (t.p.length < 4) ctx.lineTo(t.p[0] * w + 0.01, t.p[1] * h); // un seul point : un rond
    for (let i = 2; i + 1 < t.p.length; i += 2) ctx.lineTo(t.p[i] * w, t.p[i + 1] * h); // la suite du trait
    ctx.stroke(); // trace
  }
  ctx.globalCompositeOperation = 'source-over'; // remet le mode normal
}

// Charge une image à partir de son texte.
function charger(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error('image illisible')); i.src = src; }); // chargée ou erreur
}

// L'image que verra le joueur : la partie visible (rognée) de la carte, avec le brouillard noirci dessus. JPEG réduit.
export async function imagePourJoueur(src: string, o: ObjetCarte): Promise<{ image: string; w: number; h: number }> {
  const img = await charger(src); // image d'origine
  const r = o.rogne; // cadre visible (fractions)
  const sx = r.x * img.naturalWidth, sy = r.y * img.naturalHeight, sw = r.w * img.naturalWidth, sh = r.h * img.naturalHeight; // zone source
  const t = tailleJoueur(sw, sh); // taille d'envoi
  const c = document.createElement('canvas'); c.width = t.w; c.height = t.h; // canevas final
  const ctx = c.getContext('2d'); if (!ctx) throw new Error('canevas indisponible'); // contexte
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, t.w, t.h); // la partie visible
  if (!estVide(o.brouillard)) {
    const m = tailleMasque(o.iw, o.ih); // masque
    const mc = document.createElement('canvas'); mc.width = m.w; mc.height = m.h; // canevas du masque
    const mctx = mc.getContext('2d'); if (!mctx) throw new Error('canevas indisponible'); // contexte
    dessinerMasque(mctx, m.w, m.h, o.brouillard); // le noir
    ctx.drawImage(mc, r.x * m.w, r.y * m.h, r.w * m.w, r.h * m.h, 0, 0, t.w, t.h); // noir opaque par-dessus
  }
  return { image: c.toDataURL('image/jpeg', 0.82), w: t.w, h: t.h }; // résultat
}
