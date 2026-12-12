// Logique pure de l'époque (sans DOM ni réseau) : à partir d'une date du monde, on déduit ce qu'il reste du paysage
// d'OpenStreetMap (qui décrit le présent) : bâti, cultures, routes, mais aussi la position du soleil et la saison.
// ATTENTION : c'est un modèle simple de l'auteur (courbes approximatives), pas une donnée historique. Le futur est une hypothèse.
import type { Instant } from './date'; // date du monde

export type Biome = 'polaire' | 'taiga' | 'tempere' | 'mediterraneen' | 'subtropical' | 'tropical'; // climats reconnus (d'après la latitude seulement)

export interface Epoque {
  annee: number; // année
  bati: number; // part du bâti actuel qui existe (0 à 1)
  cultures: number; // part des champs et vignes actuels qui existent (0 à 1)
  routesMajeures: boolean; // routes importantes (jaunes, orange, roses sur la carte)
  routesMineures: boolean; // petites routes et rues (blanches)
  elevation: number; // hauteur du soleil au-dessus de l'horizon (radians, négative la nuit)
  azimut: number; // direction du soleil, depuis le nord vers l'est (radians)
  feuillage: number; // 0 (hiver, nu) à 1 (été, plein)
  automne: number; // 0 à 1 : couleurs d'automne
  biome: Biome; // climat du lieu
  temperatureMer: number; // température moyenne au niveau de la mer à cette date et à cette latitude (°C)
  neigeAlt: number; // altitude (m) au-dessus de laquelle il y a de la neige
  saisonNom: string; // printemps, été, automne ou hiver
  moment: string; // nuit, aube, matin, midi, après-midi, soir, crépuscule
  styleCle: string; // identifiant de ce qui change l'aspect du sol (pour savoir quand redessiner)
}

const RAD = Math.PI / 180; // degrés → radians

// Valeur d'une courbe définie par points [x, y], par interpolation linéaire (constante au-delà des extrémités).
export function courbe(points: [number, number][], x: number): number {
  if (x <= points[0][0]) return points[0][1]; // avant le premier point
  for (let i = 1; i < points.length; i++) {
    if (x <= points[i][0]) {
      const [x0, y0] = points[i - 1]; const [x1, y1] = points[i]; // segment
      return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0); // interpolation
    }
  }
  return points[points.length - 1][1]; // après le dernier point
}

// Part du bâti actuel : rien avant le néolithique, quelques villages, l'essor du XIXe siècle, puis (hypothèse) un lent déclin après 2100.
const BATI: [number, number][] = [[-10000, 0], [-4000, 0], [-3000, 0.01], [0, 0.05], [800, 0.1], [1400, 0.2], [1700, 0.3], [1850, 0.55], [1950, 0.8], [2025, 1], [2100, 1], [2300, 0.5], [3000, 0.1], [5000, 0]];
// Part des cultures actuelles : la forêt recouvre tout avant l'agriculture ; pic au XXe siècle ; hypothèse de déclin ensuite.
const CULTURES: [number, number][] = [[-10000, 0], [-6000, 0], [-4000, 0.1], [-1000, 0.3], [0, 0.45], [1000, 0.6], [1700, 0.75], [1950, 1], [2025, 1], [2100, 1], [2300, 0.5], [3000, 0.1], [5000, 0]];

// Jour de l'année (1 à 366) d'une date.
export function jourDeLAnnee(mois: number, jour: number): number {
  const cumul = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]; // jours avant chaque mois (année de 365 jours)
  return cumul[Math.min(11, Math.max(0, mois - 1))] + jour; // jour de l'année
}

// Hauteur et direction du soleil pour une latitude (degrés), un jour de l'année et une heure locale (0 à 24, midi = soleil au sud).
export function soleil(latDeg: number, jourAnnee: number, heureLocale: number): { elevation: number; azimut: number } {
  const decl = 23.44 * RAD * Math.sin(2 * Math.PI * ((284 + jourAnnee) / 365)); // déclinaison du soleil
  const phi = latDeg * RAD; // latitude
  const H = (heureLocale - 12) * 15 * RAD; // angle horaire (le soleil avance de 15° par heure)
  const sinEl = Math.sin(phi) * Math.sin(decl) + Math.cos(phi) * Math.cos(decl) * Math.cos(H); // sinus de la hauteur
  const el = Math.asin(Math.max(-1, Math.min(1, sinEl))); // hauteur
  const azSud = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(decl) * Math.cos(phi)); // azimut mesuré depuis le sud
  return { elevation: el, azimut: azSud + Math.PI }; // depuis le nord, vers l'est
}

// Arrondit à un pas (pour comparer sans bruit).
function arrondir(v: number, pas: number): number {
  return Math.round(v / pas) * pas; // multiple du pas
}

// Climat d'après la latitude (approximation : sans la distance à la mer ni les pluies, donc pas de désert reconnu).
export function biomeDe(latDeg: number): Biome {
  const l = Math.abs(latDeg); // latitude absolue
  if (l >= 66) return 'polaire';
  if (l >= 56) return 'taiga';
  if (l >= 43.5) return 'tempere';
  if (l >= 30) return 'mediterraneen';
  if (l >= 15) return 'subtropical';
  return 'tropical';
}

// Température moyenne au niveau de la mer (°C) selon la latitude et la saison (chaleur de -1 à 1) : modèle très simple.
export function temperatureMer(latDeg: number, chaleur: number): number {
  const l = Math.abs(latDeg); // latitude absolue
  const moyenne = 27 - 0.0074 * l * l; // 27 °C à l'équateur, 12 °C à 45°, -33 °C au pôle
  return moyenne + 0.16 * l * chaleur; // l'écart entre l'été et l'hiver croît avec la latitude
}

// Altitude de la limite des neiges (m) : là où la température tombe à 0 °C (baisse de 6,5 °C par 1 000 m).
export function limiteNeige(tMer: number): number {
  return tMer <= 0 ? 0 : (tMer / 6.5) * 1000; // 0 = neige partout
}

// Nom de la saison (de l'hémisphère du lieu).
export function nomSaison(jour: number, latDeg: number): string {
  const j = latDeg >= 0 ? jour : (jour + 182) % 365; // au sud, les saisons sont décalées de six mois
  if (j >= 80 && j < 172) return 'printemps';
  if (j >= 172 && j < 266) return 'été';
  if (j >= 266 && j < 355) return 'automne';
  return 'hiver';
}

// Moment de la journée d'après l'heure et la hauteur du soleil.
export function nomMoment(heure: number, elevation: number): string {
  if (elevation < -0.12) return 'nuit';
  if (elevation < 0.14) return heure < 12 ? 'aube' : 'crépuscule';
  if (heure < 11) return 'matin';
  if (heure < 14) return 'midi';
  if (heure < 18) return 'après-midi';
  return 'soir';
}

const NOMS_BIOME: Record<Biome, string> = { polaire: 'polaire (toundra)', taiga: 'taïga', tempere: 'tempéré', mediterraneen: 'méditerranéen', subtropical: 'subtropical', tropical: 'tropical' }; // noms affichés

// Phrase affichée : biome, saison, moment de la journée.
export function sentir(e: Epoque): string {
  return `${NOMS_BIOME[e.biome]} · ${e.saisonNom} · ${e.moment}`; // « tempéré · été · matin »
}

// L'époque d'une date, pour un lieu de latitude donnée.
export function epoqueDe(i: Instant, latDeg: number): Epoque {
  const bati = courbe(BATI, i.annee); // part du bâti
  const cultures = courbe(CULTURES, i.annee); // part des cultures
  const routesMajeures = i.annee >= 1750 && i.annee <= 2300; // routes importantes
  const routesMineures = i.annee >= 1850 && i.annee <= 2200; // petites routes
  const jour = jourDeLAnnee(i.mois, i.jour); // jour de l'année
  const s = soleil(latDeg, jour, i.heure + i.minute / 60); // soleil
  // Saison : pic d'été vers le 19 juillet (jour 200) dans l'hémisphère nord, inversé au sud.
  const chaleur = Math.cos((2 * Math.PI * (jour - 200)) / 365) * (latDeg >= 0 ? 1 : -1); // 1 = plein été, -1 = plein hiver
  const feuillage = Math.max(0, Math.min(1, 0.5 + chaleur * 0.9)); // feuilles : nulles en hiver, pleines en été
  const jourAutomne = latDeg >= 0 ? 300 : 117; // fin octobre (ou fin avril au sud)
  const ecart = Math.min(Math.abs(jour - jourAutomne), 365 - Math.abs(jour - jourAutomne)); // jours écartés du pic d'automne
  const automne = Math.max(0, 1 - ecart / 35); // couleurs d'automne autour de ce pic
  const tMer = temperatureMer(latDeg, chaleur); // température au niveau de la mer
  const biome = biomeDe(latDeg); // climat
  const styleCle = [biome, arrondir(bati, 0.05).toFixed(2), arrondir(cultures, 0.05).toFixed(2), routesMajeures ? 1 : 0, routesMineures ? 1 : 0, arrondir(feuillage, 0.25).toFixed(2), arrondir(automne, 0.25).toFixed(2)].join('|'); // ce qui change l'aspect du sol
  return { annee: i.annee, bati, cultures, biome, temperatureMer: tMer, neigeAlt: limiteNeige(tMer), saisonNom: nomSaison(jour, latDeg), moment: nomMoment(i.heure + i.minute / 60, s.elevation), routesMajeures, routesMineures, elevation: s.elevation, azimut: s.azimut, feuillage, automne, styleCle };
}

// L'époque d'aujourd'hui (aucun changement par rapport à la carte) : tests et valeur par défaut.
export const EPOQUE_ACTUELLE: Epoque = { annee: 2025, bati: 1, cultures: 1, routesMajeures: true, routesMineures: true, elevation: 0.8, azimut: Math.PI, feuillage: 1, automne: 0, biome: 'tempere', temperatureMer: 20, neigeAlt: 3000, saisonNom: 'été', moment: 'midi', styleCle: 'actuelle' };

// Texte court pour l'utilisateur.
export function resumeEpoque(e: Epoque): string {
  return `bâti ${Math.round(e.bati * 100)} %, cultures ${Math.round(e.cultures * 100)} %${e.routesMajeures ? '' : ', sans route'}`; // résumé
}
