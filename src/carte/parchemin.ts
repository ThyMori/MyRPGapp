// Carte manuscrite : une zone dessinée à l'encre sur du parchemin, façon carte de roman d'aventure (collines hachurées, pics, petits arbres,
// roseaux, côtes ombrées, rivières et routes à l'encre, titre en rouge dans un cartouche). Tout est tracé au canevas, sans image.
// Le dessin est approximatif et stable : une même case donne toujours les mêmes traits.
import { alea, semis } from './semis'; // tirages déterministes
import { fbm } from './terrain'; // bruit
import { lisser } from './decor3d'; // lissage des tracés
import type { Sol } from './sol'; // sols

export const ENCRE = '#3a2a1a'; // encre brune
export const ENCRE_ROUGE = '#8b2a1f'; // encre rouge des titres

// Une case de la zone, avec ce qu'on en sait.
export interface CaseParchemin {
  id: string; // identifiant de la case
  x: number; y: number; // centre en mètres (est, sud)
  contour: { x: number; y: number }[]; // sommets en mètres
  sol: Sol | null; // sol connu (null = inconnu : on ne dessine rien)
  relief: 'plat' | 'colline' | 'montagne'; // relief
  graine: number; // graine du dessin
}

// Tout ce qu'il faut pour dessiner une carte manuscrite.
export interface DonneesParchemin {
  nom: string; // titre de la carte
  cases: CaseParchemin[]; // cases de la zone
  rivieres: number[][]; // tracés [x0, y0, x1, y1…] en mètres
  routes: { pts: number[]; piste: boolean }[]; // routes
  habitat: { x: number; y: number; n: number }[]; // lieux habités
  dansZone: (x: number, y: number) => boolean; // un point (en mètres) est-il dans la zone ?
}

// Un petit arbre à l'encre : un tronc et deux chevrons.
function arbre(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y); ctx.lineTo(x, y - s * 0.5); // tronc
  ctx.moveTo(x - s * 0.5, y - s * 0.5); ctx.lineTo(x, y - s * 1.2); ctx.lineTo(x + s * 0.5, y - s * 0.5); // chevron bas
  ctx.moveTo(x - s * 0.35, y - s * 0.95); ctx.lineTo(x, y - s * 1.5); ctx.lineTo(x + s * 0.35, y - s * 0.95); // chevron haut
  ctx.stroke();
}

// Une colline : une bosse et quelques hachures du côté de l'ombre.
function colline(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  ctx.beginPath();
  ctx.moveTo(x - s, y); ctx.quadraticCurveTo(x - s * 0.3, y - s * 1.1, x + s * 0.2, y - s * 0.9); ctx.quadraticCurveTo(x + s * 0.7, y - s * 0.7, x + s, y); // la bosse
  for (let i = 0; i < 3; i++) { const t = 0.15 + i * 0.22; ctx.moveTo(x + s * (0.1 + t), y - s * (0.75 - t * 0.7)); ctx.lineTo(x + s * (0.1 + t) - s * 0.08, y - s * 0.05); } // hachures
  ctx.stroke();
}

// Une montagne : deux pics et des hachures sur la pente de droite.
function montagne(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  ctx.beginPath();
  ctx.moveTo(x - s, y); ctx.lineTo(x - s * 0.2, y - s * 1.5); ctx.lineTo(x + s * 0.3, y - s * 0.5); ctx.lineTo(x + s * 0.7, y - s * 1.1); ctx.lineTo(x + s * 1.2, y); // contour des deux pics
  for (let i = 0; i < 6; i++) { ctx.moveTo(x - s * 0.2 + s * 0.12 * i, y - s * 1.4 + s * 0.2 * i); ctx.lineTo(x - s * 0.2 + s * 0.3 * i + s * 0.2, y - s * 0.1 * i); } // hachures de la pente ombrée
  ctx.stroke();
}

// Des roseaux : trois traits verticaux et un petit trait d'eau.
function roseaux(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  ctx.beginPath();
  for (const d of [-0.5, 0, 0.5]) { ctx.moveTo(x + d * s, y); ctx.lineTo(x + d * s - 0.1 * s, y - s * 0.9); } // tiges
  ctx.moveTo(x - s, y + s * 0.2); ctx.lineTo(x + s, y + s * 0.2); // eau
  ctx.stroke();
}

// Une petite maison à l'encre, toit en rouge.
function maison(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  ctx.beginPath(); ctx.rect(x - s * 0.5, y - s * 0.5, s, s * 0.6); ctx.stroke(); // mur
  ctx.beginPath(); ctx.moveTo(x - s * 0.65, y - s * 0.5); ctx.lineTo(x, y - s * 1.1); ctx.lineTo(x + s * 0.65, y - s * 0.5); ctx.closePath();
  ctx.fillStyle = ENCRE_ROUGE; ctx.fill(); ctx.stroke(); // toit
}

// Un trait d'encre ondulé (côte, vague).
function ondule(ctx: CanvasRenderingContext2D, a: { x: number; y: number }, b: { x: number; y: number }, g: number, ampl: number): void {
  const rnd = alea(g); const mx = (a.x + b.x) / 2 + (rnd() - 0.5) * ampl * 2; const my = (a.y + b.y) / 2 + (rnd() - 0.5) * ampl * 2; // milieu décalé : trait tremblé
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(mx, my, b.x, b.y); ctx.stroke();
}

// Dessine le papier : couleur de parchemin, taches, bords vieillis.
function papier(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const pas = 4; const nw = Math.ceil(w / pas); const nh = Math.ceil(h / pas); // image réduite, agrandie ensuite
  const c = document.createElement('canvas'); c.width = nw; c.height = nh;
  const x = c.getContext('2d'); if (!x) { ctx.fillStyle = '#d8c08f'; ctx.fillRect(0, 0, w, h); return; } // repli : aplat
  const img = x.createImageData(nw, nh);
  for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) {
    const u = i / nw; const v = j / nh; // position relative
    const bord = Math.min(u, 1 - u, v, 1 - v); // distance au bord (0 à 0,5)
    const tache = fbm(i / 18, j / 18, 3); const grain = fbm(i / 3, j / 3, 2); // grandes taches et grain fin
    const k = 0.86 + 0.22 * tache + 0.06 * grain - Math.max(0, 0.16 - bord) * 2.6; // assombri près des bords
    const p = (j * nw + i) * 4;
    img.data[p] = Math.min(255, 218 * k); img.data[p + 1] = Math.min(255, 190 * k); img.data[p + 2] = Math.min(255, 140 * k); img.data[p + 3] = 255; // couleur parchemin
  }
  x.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true; ctx.drawImage(c, 0, 0, nw * pas, nh * pas);
}

// Dessine la carte manuscrite sur un canevas.
export function dessinerParchemin(cv: HTMLCanvasElement, d: DonneesParchemin): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2); // netteté
  const W = cv.clientWidth; const H = cv.clientHeight; // taille affichée
  if (W === 0 || H === 0) return; // caché
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); // taille du canevas
  const ctx = cv.getContext('2d'); if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  papier(ctx, W, H);
  // Cadre double.
  ctx.strokeStyle = ENCRE; ctx.lineWidth = 2; ctx.strokeRect(8, 8, W - 16, H - 16); ctx.lineWidth = 0.8; ctx.strokeRect(13, 13, W - 26, H - 26);
  if (d.cases.length === 0) return; // rien à dessiner
  // Mise à l'échelle : la zone entre dans la page, avec de la place pour le titre.
  const pts = d.cases.flatMap((c) => c.contour);
  const x0 = Math.min(...pts.map((p) => p.x)); const x1 = Math.max(...pts.map((p) => p.x));
  const y0 = Math.min(...pts.map((p) => p.y)); const y1 = Math.max(...pts.map((p) => p.y));
  const pad = 34; const hauteurTitre = 84; // marges (haut : boutons ; bas : titre)
  const e = Math.min((W - 2 * pad) / (x1 - x0), (H - 40 - hauteurTitre - pad) / (y1 - y0)); // pixels par mètre
  const ox = W / 2 - ((x0 + x1) / 2) * e; const oy = 40 + (H - hauteurTitre - 40) / 2 - ((y0 + y1) / 2) * e; // décalage : la zone est centrée entre les boutons du haut et le titre
  const X = (x: number) => x * e + ox; const Y = (y: number) => y * e + oy; // mètres → pixels
  const cote = Math.sqrt(3) * 0.531 * 1000 * e; // distance de centre à centre en pixels (cases d'environ 0,9 km)
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = ENCRE;
  const zone = new Map(d.cases.map((c) => [c.id, c]));
  // Côtes : le bord entre une case d'eau et une case de terre, avec deux traits d'ombrage côté mer.
  for (const c of d.cases) {
    if (c.sol !== 'eau') continue;
    for (const v of d.cases) {
      if (v.sol === 'eau' || v.sol === null || Math.hypot(v.x - c.x, v.y - c.y) > 1300) continue; // voisine de terre
      const sommets = c.contour.filter((p) => v.contour.some((q) => Math.hypot(p.x - q.x, p.y - q.y) < 8)); // les deux sommets communs
      if (sommets.length < 2) continue;
      const a = { x: X(sommets[0].x), y: Y(sommets[0].y) }; const b = { x: X(sommets[1].x), y: Y(sommets[1].y) }; // l'arête
      const nx = X(c.x) - (a.x + b.x) / 2; const ny = Y(c.y) - (a.y + b.y) / 2; const nl = Math.hypot(nx, ny) || 1; // vers la mer
      ctx.lineWidth = 1.6; ctx.globalAlpha = 1; ondule(ctx, a, b, c.graine ^ 7, 2);
      for (let k = 1; k <= 2; k++) { ctx.lineWidth = 0.8; ctx.globalAlpha = 0.6 / k; ondule(ctx, { x: a.x + (nx / nl) * 4 * k, y: a.y + (ny / nl) * 4 * k }, { x: b.x + (nx / nl) * 4 * k, y: b.y + (ny / nl) * 4 * k }, c.graine ^ (11 * k), 2); } // ombrage de la côte
      ctx.globalAlpha = 1;
    }
  }
  // Symboles par case (positions tirées au hasard, mais toujours les mêmes).
  ctx.lineWidth = 1;
  for (const c of d.cases) {
    const cx = X(c.x); const cy = Y(c.y); const r = cote * 0.5; // centre et rayon utile en pixels
    const sp = (n: number, ecart: number) => semis(c.graine, n, ecart).map((p) => ({ x: cx + p.x * r * 0.9, y: cy + p.y * r * 0.8 })); // points dans la case
    if (c.relief === 'montagne') { for (const p of sp(3, 0.7)) montagne(ctx, p.x, p.y + r * 0.2, r * 0.38); } // pics
    else if (c.relief === 'colline') { for (const p of sp(4, 0.5)) colline(ctx, p.x, p.y, r * 0.3); } // collines
    if (c.relief !== 'montagne' && c.sol === 'foret') { for (const p of sp(11, 0.22)) arbre(ctx, p.x, p.y + r * 0.15, r * 0.17); } // forêt
    else if (c.sol === 'marais') { for (const p of sp(5, 0.4)) roseaux(ctx, p.x, p.y, r * 0.18); } // marais
    else if (c.sol === 'eau') { ctx.globalAlpha = 0.55; ctx.lineWidth = 0.8; for (const p of sp(4, 0.6)) ondule(ctx, { x: p.x - r * 0.2, y: p.y }, { x: p.x + r * 0.2, y: p.y }, c.graine ^ Math.round(p.x), 1.5); ctx.globalAlpha = 1; ctx.lineWidth = 1; } // vaguelettes
    else if (c.sol === 'champ') { ctx.globalAlpha = 0.5; ctx.lineWidth = 0.7; for (const p of sp(5, 0.35)) { ctx.beginPath(); ctx.moveTo(p.x - r * 0.15, p.y); ctx.lineTo(p.x + r * 0.15, p.y); ctx.stroke(); } ctx.globalAlpha = 1; ctx.lineWidth = 1; } // sillons discrets
    else if (c.sol === 'friche') { ctx.globalAlpha = 0.6; for (const p of sp(5, 0.35)) { ctx.beginPath(); ctx.arc(p.x, p.y, 0.8, 0, Math.PI * 2); ctx.stroke(); } ctx.globalAlpha = 1; } // cailloux
  }
  // Rivières (à l'encre, un peu plus épaisses) et routes (pointillés), seulement dans la zone.
  const tracer = (pts2: number[], largeur: number, tirets: number[]): void => {
    const l = lisser(pts2, 2); ctx.setLineDash(tirets); ctx.lineWidth = largeur; ctx.beginPath(); let debut = true;
    for (let i = 0; i < l.length; i += 2) {
      if (!d.dansZone(l[i], l[i + 1])) { debut = true; continue; } // hors zone : on lève le crayon
      if (debut) { ctx.moveTo(X(l[i]), Y(l[i + 1])); debut = false; } else ctx.lineTo(X(l[i]), Y(l[i + 1]));
    }
    ctx.stroke(); ctx.setLineDash([]);
  };
  for (const r of d.rivieres) tracer(r, 1.7, []);
  for (const r of d.routes) tracer(r.pts, 1, r.piste ? [1, 3] : [6, 3]);
  // Lieux habités.
  for (const h of d.habitat) {
    if (!d.dansZone(h.x, h.y)) continue;
    const s = Math.max(4, cote * (h.n >= 60 ? 0.13 : 0.09)); // taille selon le nombre de bâtiments
    ctx.lineWidth = 1; maison(ctx, X(h.x), Y(h.y), s);
    if (h.n >= 60) maison(ctx, X(h.x) + s * 1.2, Y(h.y) + s * 0.2, s * 0.8); // une ville : deux maisons
  }
  void zone;
  // Rose des vents : une croix et un N rouge.
  ctx.strokeStyle = ENCRE; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(W - 36, 28); ctx.lineTo(W - 36, 62); ctx.moveTo(W - 50, 45); ctx.lineTo(W - 22, 45); ctx.stroke();
  ctx.fillStyle = ENCRE_ROUGE; ctx.font = `600 14px ${getComputedStyle(document.documentElement).getPropertyValue('--font-sheet-title') || 'serif'}`; ctx.textAlign = 'center'; ctx.fillText('N', W - 36, 24);
  // Cartouche du titre, en bas à gauche.
  const police = getComputedStyle(document.documentElement).getPropertyValue('--font-sheet-title') || 'serif'; // police de titre de l'app
  let taille = 26; ctx.font = `700 ${taille}px ${police}`;
  while (ctx.measureText(d.nom).width > W - 90 && taille > 12) { taille -= 2; ctx.font = `700 ${taille}px ${police}`; } // le titre tient dans la page
  const tw = ctx.measureText(d.nom).width + 36; const th = taille + 36; const tx = 24; const ty = H - 24 - th; // cartouche
  ctx.fillStyle = 'rgba(235, 215, 170, 0.9)'; ctx.fillRect(tx, ty, tw, th);
  ctx.strokeStyle = ENCRE; ctx.lineWidth = 2; ctx.strokeRect(tx, ty, tw, th); ctx.lineWidth = 0.8; ctx.strokeRect(tx + 4, ty + 4, tw - 8, th - 8); // double filet
  ctx.fillStyle = ENCRE_ROUGE; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(d.nom, tx + 18, ty + 8 + taille / 2 + 4); ctx.textBaseline = 'alphabetic';
  ctx.font = `italic 11px ${police}`; ctx.fillStyle = ENCRE; ctx.textAlign = 'left'; ctx.fillText('dessinée de mémoire, approximative', tx + 18, ty + th - 11); // mention
}
