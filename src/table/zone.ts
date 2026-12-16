// Un point (x, y) est-il dans un rectangle d'écran, avec une marge de tolérance (le doigt est gros) ? Pur, testé.
export function dansRectangle(x: number, y: number, r: { left: number; right: number; top: number; bottom: number }, marge = 0): boolean {
  return x >= r.left - marge && x <= r.right + marge && y >= r.top - marge && y <= r.bottom + marge; // dans le cadre agrandi
}
