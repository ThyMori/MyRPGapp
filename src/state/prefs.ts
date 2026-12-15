// Préférences de l'appareil (couleur des dés, son). Fonctions pures : testables sans navigateur.

import { sanitizeTheme } from '../dice3d/themes'; // thèmes de dés

// Thème des dés (identifiant : noir, classique, verre…). Remplace l'ancien choix noir / blanc.
export type DiceStyle = string;

// Remet en ordre le thème lu dans le stockage (qui peut contenir n'importe quoi) : noir par défaut ; les anciens « black » et « white » sont reconnus.
export function sanitizeDiceStyle(raw: unknown): DiceStyle {
  return sanitizeTheme(raw); // règle des thèmes
}

// Remet en ordre le réglage du son : activé par défaut, coupé seulement si la valeur est exactement false.
export function sanitizeSound(raw: unknown): boolean {
  return raw !== false; // tout ce qui n'est pas « false » garde le son
}

// Remet en ordre le réglage « annonce Réussite / Échec » : activée par défaut, coupée seulement si la valeur est exactement false.
export function sanitizeVerdict(raw: unknown): boolean {
  return raw !== false; // même règle que le son
}

// Qui lance les dés : l'application (dés 3D) ou le joueur lui-même (dés réels, il tape le résultat).
export type DiceMode = 'app' | 'irl';

// Remet en ordre le mode lu dans le stockage : l'application par défaut.
export function sanitizeDiceMode(raw: unknown): DiceMode {
  return raw === 'irl' ? 'irl' : 'app'; // seule valeur reconnue autre que l'application
}

// Niveaux de volume proposés pour les sons des dés (part de 0 à 1).
export const VOLUMES_DES = [1, 0.8, 0.5, 0.25] as const;

// Remet en ordre le volume lu dans le stockage : 80 % par défaut, sinon le niveau proposé le plus proche.
export function sanitizeVolume(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 0.8; // valeur absente ou abîmée
  return VOLUMES_DES.reduce((meilleur, v) => (Math.abs(v - raw) < Math.abs(meilleur - raw) ? v : meilleur), VOLUMES_DES[0]); // niveau le plus proche
}

// Niveau suivant dans la liste (revient au plus fort après le plus faible).
export function volumeSuivant(v: number): number {
  const i = VOLUMES_DES.findIndex((x) => x === sanitizeVolume(v)); // position actuelle
  return VOLUMES_DES[(i + 1) % VOLUMES_DES.length]; // suivant
}
