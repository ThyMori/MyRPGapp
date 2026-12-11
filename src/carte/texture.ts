// Dessin des cases façon carte de jeu de stratégie : pictogrammes par sol (arbres, sillons, vagues, maisons…) sur un fond ombré.
// Tout est tracé au canevas, sans fichier image. Le dessin d'une case ne change jamais (graine = coordonnées).
import { alea, graine, semis } from './semis'; // tirages déterministes
import type { Sol } from './sol'; // sols

// Dessine un arbre vu d'en haut : une cime ronde avec une ombre et un reflet.
function arbre(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, clair: boolean): void {
  ctx.beginPath(); ctx.ellipse(x + t * 0.06, y + t * 0.1, t * 0.2, t * 0.12, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(0, 0, 0, 0.3)'; ctx.fill(); // ombre au sol
  ctx.beginPath(); ctx.arc(x, y, t * 0.2, 0, Math.PI * 2); ctx.fillStyle = clair ? '#2f6a34' : '#1f4a27'; ctx.fill(); // cime
  ctx.beginPath(); ctx.arc(x - t * 0.06, y - t * 0.07, t * 0.1, 0, Math.PI * 2); ctx.fillStyle = clair ? 'rgba(150, 200, 90, 0.55)' : 'rgba(110, 170, 80, 0.45)'; ctx.fill(); // reflet
}

// Dessine une maison : mur et toit.
function maison(ctx: CanvasRenderingContext2D, x: number, y: number, t: number): void {
  ctx.fillStyle = '#d8cdb4'; ctx.fillRect(x - t * 0.3, y - t * 0.2, t * 0.6, t * 0.4); // mur
  ctx.beginPath(); ctx.moveTo(x - t * 0.38, y - t * 0.2); ctx.lineTo(x + t * 0.38, y - t * 0.2); ctx.lineTo(x, y - t * 0.55); ctx.closePath(); // toit
  ctx.fillStyle = '#a4553a'; ctx.fill(); // tuiles
}

// Décore une case. (cx, cy) = centre en pixels, r = rayon en pixels. `relief` = écart d'altitude avec les voisines (m), 0 si inconnu.
export function decorerCase(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, q: number, rr: number, sol: Sol | null, route: boolean, relief: number): void {
  if (r < 14) return; // trop petit pour être lisible
  const g = graine(q, rr); // graine de la case
  const t = r * 0.42; // taille d'un pictogramme
  ctx.save(); // on translate le repère au centre
  ctx.translate(cx, cy);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const pts = (n: number, e?: number) => semis(g, n, e).map((p) => ({ x: p.x * r, y: p.y * r })); // points en pixels
  const beaucoup = r > 60; // assez grand pour plus de détail
  if (sol === 'foret') {
    pts(beaucoup ? 26 : 14, 0.17).forEach((p, i) => arbre(ctx, p.x, p.y, t, i % 3 !== 0)); // forêt dense
  } else if (sol === 'champ') {
    const rnd = alea(g ^ 0x5bd1); const ang = (rnd() - 0.5) * 0.9; // inclinaison des sillons
    ctx.rotate(ang);
    for (let i = -6; i <= 6; i++) {
      ctx.beginPath(); ctx.moveTo(-r, i * r * 0.17); ctx.lineTo(r, i * r * 0.17); // un sillon
      ctx.strokeStyle = i % 2 ? 'rgba(90, 70, 20, 0.35)' : 'rgba(255, 240, 160, 0.30)'; ctx.lineWidth = Math.max(1, r * 0.05); ctx.stroke(); // alternance sombre et claire
    }
    ctx.rotate(-ang);
  } else if (sol === 'prairie') {
    ctx.strokeStyle = 'rgba(40, 90, 30, 0.7)'; ctx.lineWidth = Math.max(1, r * 0.03);
    pts(beaucoup ? 12 : 7, 0.22).forEach((p) => { for (const d of [-0.12, 0, 0.12]) { ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + d * t, p.y - t * 0.25); ctx.stroke(); } }); // touffes
  } else if (sol === 'eau') {
    ctx.strokeStyle = 'rgba(210, 235, 255, 0.55)'; ctx.lineWidth = Math.max(1, r * 0.04);
    pts(beaucoup ? 7 : 4, 0.4).forEach((p) => { ctx.beginPath(); ctx.moveTo(p.x - t * 0.4, p.y); ctx.quadraticCurveTo(p.x - t * 0.2, p.y - t * 0.2, p.x, p.y); ctx.quadraticCurveTo(p.x + t * 0.2, p.y + t * 0.2, p.x + t * 0.4, p.y); ctx.stroke(); }); // vagues
  } else if (sol === 'marais') {
    pts(4, 0.45).forEach((p) => { ctx.beginPath(); ctx.ellipse(p.x, p.y, t * 0.5, t * 0.2, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(70, 110, 130, 0.6)'; ctx.fill(); }); // flaques
    ctx.strokeStyle = '#3d5a2a'; ctx.lineWidth = Math.max(1, r * 0.035);
    pts(7, 0.25).forEach((p) => { for (const d of [-0.1, 0.1]) { ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + d * t, p.y - t * 0.5); ctx.stroke(); } }); // roseaux
  } else if (sol === 'urbain') {
    pts(beaucoup ? 5 : 3, 0.4).forEach((p) => maison(ctx, p.x, p.y, t)); // maisons
  } else if (sol === 'friche') {
    pts(8, 0.3).forEach((p, i) => { ctx.beginPath(); ctx.arc(p.x, p.y, t * (0.1 + (i % 3) * 0.05), 0, Math.PI * 2); ctx.fillStyle = i % 2 ? 'rgba(90, 100, 50, 0.75)' : 'rgba(60, 50, 30, 0.6)'; ctx.fill(); }); // buissons et cailloux
  }
  if (relief > 12) { // colline : bosses ombrées
    const n = relief > 35 ? 3 : 2; // plus haut = plus de bosses
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * r * 0.5; const y = r * 0.35; // position de la bosse
      ctx.beginPath(); ctx.arc(x, y, r * 0.3, Math.PI, 0); ctx.closePath(); // demi-cercle
      ctx.fillStyle = 'rgba(0, 0, 0, 0.22)'; ctx.fill();
      ctx.beginPath(); ctx.arc(x, y, r * 0.3, Math.PI * 1.05, Math.PI * 1.55); ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)'; ctx.lineWidth = Math.max(1, r * 0.04); ctx.stroke(); // reflet côté lumière
    }
  }
  if (route) { // chemin sinueux qui traverse la case
    const rnd = alea(g ^ 0x9e37); const a = rnd() * Math.PI; // direction du chemin
    const dx = Math.cos(a) * r * 0.95; const dy = Math.sin(a) * r * 0.95; // demi-longueur
    ctx.beginPath(); ctx.moveTo(-dx, -dy); ctx.quadraticCurveTo(-dy * 0.5, dx * 0.5, dx, dy); // courbe
    ctx.strokeStyle = 'rgba(30, 20, 10, 0.4)'; ctx.lineWidth = Math.max(2, r * 0.1); ctx.stroke(); // bord
    ctx.strokeStyle = '#d9c590'; ctx.lineWidth = Math.max(1, r * 0.06); ctx.stroke(); // sable
  }
  ctx.restore();
}
