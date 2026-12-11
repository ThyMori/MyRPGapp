// Couleur d'une case d'après son altitude. Fonction pure. Teintes volontairement sobres (carte de jeu).

// Paliers d'altitude (m) et couleur (rouge, vert, bleu).
const PALIERS: [number, [number, number, number]][] = [
  [0, [64, 112, 150]], // mer, rivière
  [5, [108, 150, 98]], // plaine côtière
  [60, [128, 166, 104]], // plaine
  [200, [150, 170, 106]], // collines basses
  [500, [160, 160, 108]], // collines
  [900, [150, 132, 100]], // moyenne montagne
  [1500, [130, 118, 104]], // montagne
  [2500, [190, 190, 190]], // haute montagne
  [3500, [240, 240, 244]], // neiges
];

// Couleur « rgb(r, g, b) » pour une altitude en mètres (mélange doux entre deux paliers).
export function couleurAltitude(alt: number): string {
  if (alt <= PALIERS[0][0]) return `rgb(${PALIERS[0][1].join(', ')})`; // sous le premier palier
  for (let i = 1; i < PALIERS.length; i++) {
    const [a1, c1] = PALIERS[i]; // palier du haut
    const [a0, c0] = PALIERS[i - 1]; // palier du bas
    if (alt <= a1) {
      const t = (alt - a0) / (a1 - a0); // position entre les deux
      return `rgb(${c0.map((v, k) => Math.round(v + (c1[k] - v) * t)).join(', ')})`; // mélange
    }
  }
  return `rgb(${PALIERS[PALIERS.length - 1][1].join(', ')})`; // au-dessus du dernier palier
}
