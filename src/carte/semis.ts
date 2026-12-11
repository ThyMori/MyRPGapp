// Tirages déterministes pour décorer les cases : même case = même dessin à chaque affichage. Fonctions pures.

// Graine propre à une case (mélange des deux coordonnées).
export function graine(q: number, r: number): number {
  return (Math.imul(q | 0, 73856093) ^ Math.imul(r | 0, 19349663)) >>> 0; // mélange d'entiers
}

// Petit générateur pseudo-aléatoire (mulberry32) : rend des nombres dans [0, 1[.
export function alea(g: number): () => number {
  let a = g >>> 0; // état
  return () => {
    a = (a + 0x6d2b79f5) >>> 0; // avance
    let t = a; // mélange
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296; // dans [0, 1[
  };
}

// `n` points répartis dans un hexagone « pointe en haut » de rayon 1 centré en (0, 0), sans trop se serrer (tirage avec écart minimal).
export function semis(g: number, n: number, ecartMin = 0.28): { x: number; y: number }[] {
  const rnd = alea(g); // générateur
  const pts: { x: number; y: number }[] = []; // résultat
  for (let essai = 0; essai < n * 30 && pts.length < n; essai++) {
    const x = (rnd() * 2 - 1) * 0.82; // largeur de l'hexagone ≈ 0,87 de chaque côté
    const y = (rnd() * 2 - 1) * 0.9; // hauteur
    if (Math.abs(x) * 0.5 + Math.abs(y) * 0.866 > 0.78 || Math.abs(x) > 0.78) continue; // hors de l'hexagone (avec marge)
    if (pts.some((p) => Math.hypot(p.x - x, p.y - y) < ecartMin)) continue; // trop près d'un autre
    pts.push({ x, y }); // gardé
  }
  return pts.sort((a, b) => a.y - b.y); // du fond vers le devant (les arbres se recouvrent bien)
}
