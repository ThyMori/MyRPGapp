// Dessin des rivières, des bâtiments et des reliefs en perspective (canevas 2D). Tout est tracé par le code, sans image.
import { alea, semis } from './semis'; // tirages déterministes

// Lisse une ligne brisée (coins coupés, méthode de Chaikin) : les méandres deviennent courbes. Points = [x0, y0, x1, y1…].
export function lisser(pts: number[], tours = 2): number[] {
  let p = pts; // ligne courante
  for (let t = 0; t < tours; t++) {
    if (p.length < 6) return p; // trop courte
    const q: number[] = [p[0], p[1]]; // on garde l'extrémité de départ
    for (let i = 0; i + 3 < p.length; i += 2) {
      q.push(0.75 * p[i] + 0.25 * p[i + 2], 0.75 * p[i + 1] + 0.25 * p[i + 3]); // point au quart
      q.push(0.25 * p[i] + 0.75 * p[i + 2], 0.25 * p[i + 1] + 0.75 * p[i + 3]); // point aux trois quarts
    }
    q.push(p[p.length - 2], p[p.length - 1]); // on garde l'extrémité d'arrivée
    p = q;
  }
  return p;
}

// Type de relief d'une case : plat, colline ou montagne (d'après l'altitude et l'écart avec les voisines).
export function typeRelief(alt: number, ecart: number): 'plat' | 'colline' | 'montagne' {
  if (ecart > 45 || alt > 1000) return 'montagne'; // forte pente ou haute altitude
  if (ecart > 15) return 'colline'; // bosse nette
  return 'plat';
}

// Un tronçon de rivière : trois passes (berge sombre, eau, reflet).
export function tracerEau(ctx: CanvasRenderingContext2D, pts: number[], largeur: number, alpha: number): void {
  if (pts.length < 4 || alpha <= 0) return; // rien à tracer
  ctx.save(); ctx.globalAlpha = alpha; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const chemin = () => { ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); }; // tracé
  chemin(); ctx.strokeStyle = 'rgba(30, 45, 30, 0.75)'; ctx.lineWidth = largeur + 3; ctx.stroke(); // berge
  chemin(); ctx.strokeStyle = '#3d86b8'; ctx.lineWidth = largeur; ctx.stroke(); // eau
  chemin(); ctx.strokeStyle = 'rgba(190, 225, 250, 0.55)'; ctx.lineWidth = Math.max(1, largeur * 0.3); ctx.stroke(); // reflet au milieu
  ctx.restore();
}

// Un bâtiment en pseudo-3D : ombre, mur, toit décalé vers le haut. (x, y) = centre, w et l en pixels, ang en degrés.
export function tracerMaison(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, l: number, ang: number, alpha: number, g: number): void {
  if (alpha <= 0) return; // invisible
  const hauteur = Math.max(2, Math.min(w, l) * 0.55); // hauteur apparente du mur
  const teinte = alea(g)(); // variation de couleur d'une maison à l'autre
  ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, y); ctx.rotate((ang * Math.PI) / 180);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)'; ctx.fillRect(-l / 2 + 2, -w / 2 + 2, l, w); // ombre portée
  ctx.fillStyle = teinte > 0.5 ? '#d9ceb6' : '#cbbfa6'; ctx.fillRect(-l / 2, -w / 2, l, w); // mur (vu d'en haut)
  ctx.translate(0, -hauteur * 0.5); // le toit est décalé vers le haut
  ctx.fillStyle = teinte > 0.66 ? '#b0553b' : teinte > 0.33 ? '#9c4a35' : '#7a5a4a'; ctx.fillRect(-l / 2, -w / 2, l, w); // toit
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)'; ctx.fillRect(-l / 2, -w / 2, l, w / 2); // pan éclairé
  ctx.strokeStyle = 'rgba(40, 20, 10, 0.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-l / 2, 0); ctx.lineTo(l / 2, 0); ctx.stroke(); // faîtage
  ctx.restore();
}

// Une montagne : quelques pics à deux faces (claire et sombre), neige au sommet si l'altitude le permet. r = rayon de la case en pixels.
export function tracerMontagne(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, g: number, alt: number, ecart: number): void {
  const n = ecart > 90 ? 3 : 2; // plus de relief, plus de pics
  const haut = r * Math.min(0.8, 0.4 + ecart / 300); // hauteur des pics
  const pics = semis(g, n, 0.6).map((p) => ({ x: cx + p.x * r * 0.55, y: cy + p.y * r * 0.4 + r * 0.2 })).sort((a, b) => a.y - b.y); // du fond au devant
  for (const p of pics) {
    const base = haut * 0.5; // demi-largeur de la base
    const sommet = { x: p.x, y: p.y - haut }; // pointe
    ctx.beginPath(); ctx.moveTo(p.x - base, p.y); ctx.lineTo(sommet.x, sommet.y); ctx.lineTo(p.x + base * 0.15, p.y); ctx.closePath(); ctx.fillStyle = '#8f8574'; ctx.fill(); // face éclairée (gauche)
    ctx.beginPath(); ctx.moveTo(sommet.x, sommet.y); ctx.lineTo(p.x + base, p.y); ctx.lineTo(p.x + base * 0.15, p.y); ctx.closePath(); ctx.fillStyle = '#5c5448'; ctx.fill(); // face à l'ombre (droite)
    ctx.beginPath(); ctx.moveTo(sommet.x, sommet.y); ctx.lineTo(p.x - base * 0.25, p.y - haut * 0.55); ctx.lineTo(p.x + base * 0.05, p.y - haut * 0.4); ctx.closePath(); ctx.fillStyle = 'rgba(255, 255, 255, 0.18)'; ctx.fill(); // arête claire
    if (alt > 1700) { // neige
      ctx.beginPath(); ctx.moveTo(sommet.x, sommet.y); ctx.lineTo(p.x - base * 0.38, p.y - haut * 0.62); ctx.lineTo(p.x - base * 0.1, p.y - haut * 0.5); ctx.lineTo(p.x + base * 0.12, p.y - haut * 0.62); ctx.lineTo(p.x + base * 0.3, p.y - haut * 0.55); ctx.closePath(); ctx.fillStyle = '#f2f5f8'; ctx.fill();
    }
  }
}

// Une colline : deux ou trois bosses ombrées.
export function tracerColline(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, g: number): void {
  const pts = semis(g, 3, 0.55).map((p) => ({ x: cx + p.x * r * 0.7, y: cy + p.y * r * 0.5 + r * 0.2 })).sort((a, b) => a.y - b.y); // bosses
  for (const p of pts) {
    const rayon = r * 0.32; // rayon d'une bosse
    ctx.beginPath(); ctx.ellipse(p.x, p.y, rayon, rayon * 0.75, 0, Math.PI, 0); ctx.closePath();
    const d = ctx.createLinearGradient(p.x - rayon, p.y, p.x + rayon, p.y); d.addColorStop(0, 'rgba(255, 255, 220, 0.3)'); d.addColorStop(1, 'rgba(20, 30, 10, 0.4)'); // éclairée à gauche, sombre à droite
    ctx.fillStyle = d; ctx.fill();
  }
}

// Un tronçon de route : bord sombre puis surface claire ; une piste est plus fine et en pointillés.
export function tracerRoute(ctx: CanvasRenderingContext2D, pts: number[], largeur: number, piste: boolean, alpha: number): void {
  if (pts.length < 4 || alpha <= 0) return; // rien à tracer
  ctx.save(); ctx.globalAlpha = alpha; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const chemin = () => { ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); }; // tracé
  if (piste) {
    chemin(); ctx.setLineDash([5, 4]); ctx.strokeStyle = 'rgba(70, 45, 20, 0.85)'; ctx.lineWidth = Math.max(1.2, largeur * 0.5); ctx.stroke(); // piste en pointillés
  } else {
    chemin(); ctx.strokeStyle = 'rgba(40, 28, 14, 0.8)'; ctx.lineWidth = largeur + 2; ctx.stroke(); // bord
    chemin(); ctx.strokeStyle = '#e6d6a0'; ctx.lineWidth = largeur; ctx.stroke(); // surface
  }
  ctx.restore();
}

// Un hameau, un village ou une ville : quelques maisons groupées, de plus en plus nombreuses avec le nombre de bâtiments. r = rayon de la case en pixels.
export function tracerVillage(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, n: number, g: number, alpha: number): void {
  if (n < 4 || alpha <= 0) return; // maisons isolées : rien
  const nb = n < 15 ? 2 : n < 60 ? 4 : n < 200 ? 7 : 11; // nombre de maisons dessinées
  const etalement = r * (n < 15 ? 0.14 : n < 60 ? 0.2 : n < 200 ? 0.27 : 0.34); // taille du groupe
  const rnd = alea(g ^ 0x51ed); // hasard stable
  const pts = semis(g ^ 0x7f4a, nb, 0.3).map((p) => ({ x: x + p.x * etalement, y: y + p.y * etalement })); // positions
  for (const p of pts) tracerMaison(ctx, p.x, p.y, Math.max(4, r * 0.1), Math.max(5, r * 0.15), Math.round(rnd() * 6) * 15 - 45, alpha, Math.floor(rnd() * 1e6)); // une maison
}
