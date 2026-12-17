// Mouvement d'un dé qui roule : arrive en volant, rebondit, tourne de moins en moins vite et s'arrête EXACTEMENT sur l'orientation finale.
// Pur (Three.js seulement pour les quaternions) : testé sans navigateur. Le résultat est décidé ailleurs ; ici on n'anime que.
import { Quaternion, Vector3 } from 'three'; // quaternions

export interface Vol {
  debut: { x: number; z: number }; // point de départ (unités de la scène)
  repos: { x: number; z: number }; // place finale
  retard: number; // retard de départ (s)
  duree: number; // durée du roulé (s)
  axe: Vector3; // axe de la roulade (horizontal)
  tours: number; // tours de la roulade (signés)
  haut: number; // hauteur de départ
  rebonds: [number, number]; // hauteurs des deux rebonds
}

const easeOut = (t: number): number => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3); // ralentit

// Prépare le vol d'un dé vers sa place. `distance` = d'où il arrive (unités de la scène).
export function planVol(repos: { x: number; z: number }, distance: number, rng: () => number): Vol {
  const a = rng() * Math.PI * 2, d = distance * (0.7 + rng() * 0.5);
  const ang = rng() * Math.PI * 2;
  return {
    debut: { x: repos.x + Math.cos(a) * d, z: repos.z + Math.sin(a) * d }, repos, retard: rng() * 0.12, duree: 0.95 + rng() * 0.5,
    axe: new Vector3(Math.cos(ang), 0, Math.sin(ang)), tours: (rng() < 0.5 ? -1 : 1) * (1.5 + rng() * 1.5), haut: 2.2 + rng() * 1.2, rebonds: [0.7 + rng() * 0.4, 0.25 + rng() * 0.2],
  };
}

export interface EtatVol { x: number; y: number; z: number; q: Quaternion; fini: boolean }

// État à l'instant t (secondes depuis le lancer). `finale` = orientation d'arrivée, `reposY` = hauteur du centre posé, `rayon` = distance du centre à son coin le plus lointain.
export function etatVol(v: Vol, t: number, finale: Quaternion, reposY: number, rayon: number): EtatVol {
  const u = (t - v.retard) / v.duree;
  if (u >= 1) return { x: v.repos.x, y: reposY, z: v.repos.z, q: finale.clone(), fini: true };
  if (u <= 0) {
    const q0 = new Quaternion().setFromAxisAngle(v.axe, v.tours * Math.PI * 2).multiply(finale);
    return { x: v.debut.x, y: reposY + v.haut, z: v.debut.z, q: q0, fini: false };
  }
  const e = easeOut(u); // avancement du trajet
  const x = v.debut.x + (v.repos.x - v.debut.x) * e, z = v.debut.z + (v.repos.z - v.debut.z) * e;
  // Hauteur : une chute, puis deux rebonds de plus en plus petits.
  let h: number;
  if (u < 0.42) { const s = u / 0.42; h = v.haut * (1 - s * s); }
  else if (u < 0.72) { const s = (u - 0.42) / 0.3; h = v.rebonds[0] * 4 * s * (1 - s); }
  else if (u < 0.9) { const s = (u - 0.72) / 0.18; h = v.rebonds[1] * 4 * s * (1 - s); }
  else h = 0;
  // Rotation qui s'éteint ; tant qu'il tourne, le dé se soulève pour que ses coins ne rentrent pas dans la table.
  const reste = 1 - e, angle = v.tours * Math.PI * 2 * reste * reste;
  const soulevement = Math.max(0, rayon - reposY) * Math.min(1, Math.abs(angle) / 1.2);
  const q = new Quaternion().setFromAxisAngle(v.axe, angle).multiply(finale);
  return { x, y: reposY + h + soulevement, z, q, fini: false };
}

// Durée totale d'un jet (s) : le dé le plus lent.
export function dureeJet(vols: readonly Vol[]): number {
  return vols.reduce((m, v) => Math.max(m, v.retard + v.duree), 0);
}
