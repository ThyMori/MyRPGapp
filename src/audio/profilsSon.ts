// Sonorité de chaque famille de thème de dés : quels enregistrements, à quelle vitesse (hauteur), quels filtres et résonances, quel écho.
// Un seul jeu de petits enregistrements libres (public/sons/des/, voir LICENCE.txt) sert à tous les thèmes : on change leur timbre par ces réglages.
// Fonctions pures (testées) : le moteur (diceSound.ts) ne fait que les lire.
import type { SonDe } from '../dice3d/themes'; // familles de sons

// Les enregistrements disponibles, par groupe.
export const ECHANTILLONS = { bois: ['bois-1', 'bois-2', 'bois-3'], dur: ['dur-1', 'dur-2', 'dur-3', 'dur-4'] } as const;
// Le choc isolé (dé qui se pose).
export const CHOC = 'choc';
// Tous les noms de fichiers à charger.
export const TOUS_LES_SONS: string[] = [...ECHANTILLONS.bois, ...ECHANTILLONS.dur, CHOC];

// Une résonance : un pic de fréquence qui fait « sonner » le dé (verre, métal).
export interface Resonance {
  f: number; // fréquence en Hz
  q: number; // finesse du pic
  gain: number; // renforcement en dB
}

// Réglages d'une sonorité.
export interface ProfilSon {
  groupe: keyof typeof ECHANTILLONS; // enregistrements du roulement
  vitesse: [number, number]; // vitesse de lecture mini et maxi (1 = tel quel ; moins = plus grave)
  vitesseChoc: [number, number]; // idem pour le choc final
  passeHaut: number; // fréquence du passe-haut en Hz (0 = aucun)
  passeBas: number; // fréquence du passe-bas en Hz (0 = aucun)
  resonances: Resonance[]; // pics de résonance
  echo: number; // durée de l'écho en secondes (0 = aucun)
  melange: number; // part d'écho dans le son (0 à 1)
  gain: number; // niveau général
  bip: boolean; // un petit bip électronique à l'arrivée (science-fiction)
}

export const PROFILS: Record<SonDe, ProfilSon> = {
  bois: { groupe: 'bois', vitesse: [0.95, 1.08], vitesseChoc: [0.95, 1.1], passeHaut: 0, passeBas: 0, resonances: [], echo: 0, melange: 0, gain: 1, bip: false },
  dur: { groupe: 'dur', vitesse: [0.95, 1.1], vitesseChoc: [1, 1.2], passeHaut: 0, passeBas: 0, resonances: [], echo: 0, melange: 0, gain: 1, bip: false },
  verre: { groupe: 'dur', vitesse: [1.25, 1.45], vitesseChoc: [1.5, 1.8], passeHaut: 600, passeBas: 0, resonances: [{ f: 2900, q: 16, gain: 9 }, { f: 4700, q: 20, gain: 7 }], echo: 0.45, melange: 0.22, gain: 0.85, bip: false },
  metal: { groupe: 'dur', vitesse: [1.1, 1.3], vitesseChoc: [1.15, 1.4], passeHaut: 400, passeBas: 0, resonances: [{ f: 1750, q: 12, gain: 8 }, { f: 3100, q: 14, gain: 8 }, { f: 5200, q: 16, gain: 5 }], echo: 0.3, melange: 0.18, gain: 0.9, bip: false },
  grave: { groupe: 'bois', vitesse: [0.62, 0.78], vitesseChoc: [0.55, 0.7], passeHaut: 0, passeBas: 2200, resonances: [{ f: 140, q: 2, gain: 6 }], echo: 1.4, melange: 0.3, gain: 1.05, bip: false },
  electro: { groupe: 'dur', vitesse: [1.05, 1.2], vitesseChoc: [1.1, 1.3], passeHaut: 450, passeBas: 0, resonances: [{ f: 2300, q: 7, gain: 7 }], echo: 0.25, melange: 0.2, gain: 0.9, bip: true },
};

// Un nombre entre a et b selon un tirage rng (0 à 1, exclu).
export function entre(a: number, b: number, rng: () => number): number {
  return a + (b - a) * rng(); // interpolation
}

// Choisit un enregistrement du roulement pour la famille donnée.
export function choisirRoulement(p: ProfilSon, rng: () => number): string {
  const liste = ECHANTILLONS[p.groupe]; // enregistrements du groupe
  return liste[Math.min(liste.length - 1, Math.floor(rng() * liste.length))]; // un au hasard
}

// Garde au plus `max` chocs, les plus forts (sinon vingt dés feraient une bouillie sonore), triés par instant.
export function chocsRetenus<T extends { strength: number; at: number }>(events: T[], max: number): T[] {
  return [...events].sort((a, b) => b.strength - a.strength).slice(0, max).sort((a, b) => a.at - b.at); // plus forts, puis dans l'ordre du temps
}

// Niveau d'un lancer selon le nombre de dés et le volume réglé (0 à 1).
export function niveauLancer(nbDes: number, volume: number): number {
  return Math.min(1, 1.6 / Math.sqrt(Math.max(1, nbDes))) * 0.9 * Math.max(0, Math.min(1, volume)); // moins fort avec beaucoup de dés
}
