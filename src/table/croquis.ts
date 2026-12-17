// Traits « dessinés au crayon » : petits écarts réguliers (toujours les mêmes pour une même graine) autour d'un tracé propre. Pur, sans DOM.
export interface Pt { x: number; y: number }

// Générateur pseudo-aléatoire déterministe (mulberry32) : même graine, mêmes nombres, donc le dessin ne bouge pas d'un affichage à l'autre.
export function alea(graine: number): () => number {
  let a = (graine >>> 0) || 1;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Graine tirée d'un texte (identifiant d'un voyage…).
export function graineDe(texte: string): number {
  let h = 2166136261; for (let i = 0; i < texte.length; i++) { h ^= texte.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0;
}

// Reprend un tracé (suite de points) comme une main le ferait : chaque segment est coupé en petits morceaux de longueur `pas` et chaque point intermédiaire dévie un peu de côté (±amplitude).
// Les extrémités et les sommets du tracé restent en place (à `amplitude / 2` près).
export function traitCrayon(pts: readonly Pt[], amplitude: number, pas: number, graine: number): Pt[] {
  if (pts.length < 2 || !(pas > 0)) return pts.map((p) => ({ ...p }));
  const r = alea(graine); const res: Pt[] = [{ ...pts[0] }];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i]; const dx = b.x - a.x, dy = b.y - a.y; const L = Math.hypot(dx, dy);
    const n = Math.max(1, Math.round(L / pas)); const nx = L > 0 ? -dy / L : 0, ny = L > 0 ? dx / L : 0; // normale
    for (let k = 1; k <= n; k++) {
      const t = k / n; const e = k === n ? (r() - 0.5) * amplitude : (r() - 0.5) * 2 * amplitude; // les sommets bougent moins
      res.push({ x: a.x + dx * t + nx * e, y: a.y + dy * t + ny * e });
    }
  }
  return res;
}

// Les six sommets d'un hexagone un peu tremblé (pointe en haut), centre (cx, cy), rayon R.
export function hexagoneMain(cx: number, cy: number, R: number, graine: number, tremble = 0.06): Pt[] {
  const r = alea(graine);
  return Array.from({ length: 6 }, (_, k) => { const a = (Math.PI / 180) * (60 * k - 30); const ρ = R * (1 + (r() - 0.5) * 2 * tremble); return { x: cx + ρ * Math.cos(a) + (r() - 0.5) * R * tremble, y: cy + ρ * Math.sin(a) + (r() - 0.5) * R * tremble }; });
}

// Quelques hachures obliques à l'intérieur d'un hexagone (comme un coup de crayon pour griser une case), en segments « M x y L x y ».
export function hachures(cx: number, cy: number, R: number, graine: number): string {
  const r = alea(graine); let d = '';
  for (let k = -2; k <= 2; k++) { const x0 = cx + k * R * 0.28 - R * 0.3 + (r() - 0.5) * R * 0.08; const y0 = cy + R * 0.5 + (r() - 0.5) * R * 0.1; d += `M${x0.toFixed(1)} ${y0.toFixed(1)}L${(x0 + R * 0.6).toFixed(1)} ${(cy - R * 0.5 + (r() - 0.5) * R * 0.1).toFixed(1)}`; }
  return d;
}

// Tracé SVG « M x y L … » d'une suite de points.
export function cheminPoints(pts: readonly Pt[], ferme = false): string {
  return pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join('') + (ferme ? 'Z' : '');
}
