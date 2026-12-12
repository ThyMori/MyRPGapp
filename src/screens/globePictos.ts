// Dessin des pictogrammes d'une case du globe (canevas 2D) : un petit signe par type de sol.
import type { Classe, Resume } from '../globe/terrainHexa'; // types de sol

// Dessine un signe de taille s centré en (x, y).
function signe(g: CanvasRenderingContext2D, classe: Classe, x: number, y: number, s: number): void {
  g.lineWidth = Math.max(1, s * 0.12); // trait proportionnel
  g.lineCap = 'round'; // bouts arrondis
  switch (classe) {
    case 'foret': // un arbre : tronc et couronne ronde
      g.strokeStyle = '#4a3320';
      g.beginPath(); g.moveTo(x, y + s * 0.5); g.lineTo(x, y + s * 0.05); g.stroke(); // tronc
      g.fillStyle = '#2f7d32';
      g.beginPath(); g.arc(x, y - s * 0.2, s * 0.42, 0, Math.PI * 2); g.fill(); // couronne
      break;
    case 'prairie': // une touffe d'herbe
      g.strokeStyle = '#8fd36a';
      for (const dx of [-0.3, 0, 0.3]) { g.beginPath(); g.moveTo(x + dx * s, y + s * 0.4); g.lineTo(x + dx * s * 1.6, y - s * 0.35); g.stroke(); } // trois brins
      break;
    case 'champs': // des sillons
      g.strokeStyle = '#d9b44a';
      for (const dy of [-0.3, 0, 0.3]) { g.beginPath(); g.moveTo(x - s * 0.5, y + dy * s); g.lineTo(x + s * 0.5, y + dy * s); g.stroke(); } // trois traits
      break;
    case 'vigne': // un rang de vigne avec une grappe
      g.strokeStyle = '#6b8e3a';
      g.beginPath(); g.moveTo(x - s * 0.5, y + s * 0.35); g.lineTo(x + s * 0.5, y + s * 0.35); g.stroke(); // le rang
      g.fillStyle = '#7b3fa0';
      for (const [dx, dy] of [[-0.18, -0.1], [0.18, -0.1], [0, 0.12]]) { g.beginPath(); g.arc(x + dx * s, y + dy * s, s * 0.17, 0, Math.PI * 2); g.fill(); } // grains
      break;
    case 'eau': // vagues
      g.strokeStyle = '#4aa3df';
      for (const dy of [-0.2, 0.2]) {
        g.beginPath();
        g.moveTo(x - s * 0.5, y + dy * s);
        g.quadraticCurveTo(x - s * 0.25, y + dy * s - s * 0.25, x, y + dy * s);
        g.quadraticCurveTo(x + s * 0.25, y + dy * s + s * 0.25, x + s * 0.5, y + dy * s);
        g.stroke(); // une vague
      }
      break;
    case 'urbain': // une maison
      g.fillStyle = '#e8d8c4';
      g.fillRect(x - s * 0.35, y - s * 0.05, s * 0.7, s * 0.45); // murs
      g.fillStyle = '#b5523b';
      g.beginPath(); g.moveTo(x - s * 0.45, y - s * 0.05); g.lineTo(x, y - s * 0.5); g.lineTo(x + s * 0.45, y - s * 0.05); g.closePath(); g.fill(); // toit
      break;
    case 'lande': // une touffe de bruyère
      g.fillStyle = '#a0689a';
      for (const [dx, dy] of [[-0.25, 0.1], [0.2, 0.15], [0, -0.2]]) { g.beginPath(); g.arc(x + dx * s, y + dy * s, s * 0.2, 0, Math.PI * 2); g.fill(); } // trois buissons
      break;
    case 'sable': // des grains
      g.fillStyle = '#f0d58a';
      for (const [dx, dy] of [[-0.3, 0.2], [0.1, 0.3], [0.3, -0.1], [-0.1, -0.2]]) { g.beginPath(); g.arc(x + dx * s, y + dy * s, s * 0.1, 0, Math.PI * 2); g.fill(); } // quatre points
      break;
    case 'roche': // un rocher en triangle
      g.fillStyle = '#9a9a9a';
      g.beginPath(); g.moveTo(x - s * 0.5, y + s * 0.4); g.lineTo(x - s * 0.05, y - s * 0.45); g.lineTo(x + s * 0.5, y + s * 0.4); g.closePath(); g.fill(); // montagne
      break;
    default: break; // « terre » : rien
  }
}

// Dessine le résumé d'une case : plusieurs signes du sol dominant, et un petit signe du deuxième.
// (cx, cy) = centre de la case à l'écran, r = son rayon en pixels.
export function dessinerResume(g: CanvasRenderingContext2D, r: Resume, cx: number, cy: number, rayon: number): void {
  if (r.principal === 'terre' || rayon < 6) return; // rien à montrer, ou case trop petite
  const haut = r.secondaire ? -0.12 : 0; // décalage vers le haut s'il y a un deuxième signe
  const taille = rayon * 0.55; // taille d'un signe
  const places: [number, number][] = r.partPrincipal >= 0.6 ? [[-0.38, 0.1], [0.38, 0.1], [0, -0.22]] : [[-0.25, 0], [0.25, 0]]; // 3 signes si le sol domine nettement, sinon 2
  for (const [dx, dy] of places) signe(g, r.principal, cx + dx * rayon, cy + (dy + haut) * rayon, taille); // sol dominant
  if (r.secondaire) signe(g, r.secondaire, cx, cy + rayon * 0.5, taille * 0.7); // deuxième sol, plus petit, en bas
}
