// Logique pure du glissement qui ouvre le tiroir : il doit partir du bord gauche de l'écran.

export const BORD_PX = 28; // largeur de la zone de départ, au bord gauche

// Le geste (départ x0, déplacement dx/dy en pixels) ouvre-t-il le tiroir ?
export function ouvreTiroir(x0: number, dx: number, dy: number): boolean {
  if (x0 > BORD_PX) return false; // le doigt n'est pas parti du bord
  return dx >= 60 && dx >= Math.abs(dy) * 2; // assez long et assez horizontal, vers la droite
}

// Le geste ferme-t-il le tiroir ? (vers la gauche, n'importe où)
export function fermeTiroir(dx: number, dy: number): boolean {
  return dx <= -60 && -dx >= Math.abs(dy) * 2; // assez long, horizontal, vers la gauche
}
