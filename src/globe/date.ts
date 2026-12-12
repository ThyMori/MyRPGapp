// Logique pure de la date du monde (sans DOM ni réseau) : saisie, texte français, choix de la carte historique.

export interface Instant {
  annee: number; // année (négative avant J.-C. : -500 = 500 av. J.-C.)
  mois: number; // 1 à 12
  jour: number; // 1 à 31
  heure: number; // 0 à 23
  minute: number; // 0 à 59
}

export const ANNEE_MIN = -123000; // la plus ancienne carte disponible
export const ANNEE_MAX = 9999; // le futur est permis jusque-là
export const DERNIERE_CARTE = 2012; // au-delà, on utilise les frontières actuelles

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']; // noms des mois

// L'instant présent, d'après une date JavaScript (heure locale de l'appareil).
export function maintenant(d: Date = new Date()): Instant {
  return { annee: d.getFullYear(), mois: d.getMonth() + 1, jour: d.getDate(), heure: d.getHours(), minute: d.getMinutes() }; // champs locaux
}

// Nombre de jours d'un mois (calendrier grégorien, année bissextile comprise).
export function joursDuMois(annee: number, mois: number): number {
  if (mois === 2) return annee % 4 === 0 && (annee % 100 !== 0 || annee % 400 === 0) ? 29 : 28; // février
  return [4, 6, 9, 11].includes(mois) ? 30 : 31; // mois de 30 ou 31 jours
}

// Ramène une saisie dans des valeurs valides (bornes, jour du mois).
export function corriger(i: Instant): Instant {
  const borne = (v: number, a: number, b: number) => Math.min(b, Math.max(a, Math.trunc(Number.isFinite(v) ? v : a))); // entier borné
  const annee = borne(i.annee, ANNEE_MIN, ANNEE_MAX); // année valide
  const mois = borne(i.mois, 1, 12); // mois valide
  return { annee, mois, jour: borne(i.jour, 1, joursDuMois(annee, mois)), heure: borne(i.heure, 0, 23), minute: borne(i.minute, 0, 59) }; // jour compris dans le mois
}

// Texte français : « 12 décembre 2026, 01:30 » ou « 3 mars 500 av. J.-C., 08:00 ».
export function enTexte(i: Instant): string {
  const annee = i.annee <= 0 ? `${i.annee === 0 ? 1 : -i.annee} av. J.-C.` : String(i.annee); // négatif = av. J.-C. (-500 = 500 av. J.-C.)
  const hh = String(i.heure).padStart(2, '0'); // heures sur 2 chiffres
  const mm = String(i.minute).padStart(2, '0'); // minutes sur 2 chiffres
  return `${i.jour === 1 ? '1er' : i.jour} ${MOIS[i.mois - 1]} ${annee}, ${hh}:${mm}`; // assemble
}

// Compare deux instants à la minute près : -1, 0 ou 1.
export function comparer(a: Instant, b: Instant): number {
  const ka = [a.annee, a.mois, a.jour, a.heure, a.minute]; // clé de a
  const kb = [b.annee, b.mois, b.jour, b.heure, b.minute]; // clé de b
  for (let k = 0; k < ka.length; k++) if (ka[k] !== kb[k]) return ka[k] < kb[k] ? -1 : 1; // premier écart
  return 0; // identiques
}

export type ChoixCarte = { type: 'actuelle' } | { type: 'historique'; annee: number }; // quelle carte afficher

// Choisit la carte : la dernière dont l'année est ≤ à la date ; au-delà de la dernière carte, les frontières actuelles.
export function choisirCarte(annees: number[], annee: number): ChoixCarte {
  if (annee > DERNIERE_CARTE) return { type: 'actuelle' }; // après 2012 (et futur) : frontières actuelles
  const triees = [...annees].sort((a, b) => a - b); // ordre chronologique
  let choix = triees[0]; // avant la première carte : on prend la première
  for (const a of triees) if (a <= annee) choix = a; // la plus récente qui ne dépasse pas
  return choix === undefined ? { type: 'actuelle' } : { type: 'historique', annee: choix }; // sans liste : actuelle
}

// Jour de la semaine d'une date (0 = lundi … 6 = dimanche), calendrier grégorien prolongé (valable aussi avant J.-C.).
export function jourSemaine(annee: number, mois: number, jour: number): number {
  const a = mois <= 2 ? annee - 1 : annee; // l'année commence en mars pour le calcul
  const ere = Math.floor(a / 400); // période de 400 ans
  const aEre = a - ere * 400; // année dans la période
  const m = mois + (mois > 2 ? -3 : 9); // mois à partir de mars (0 à 11)
  const jAn = Math.floor((153 * m + 2) / 5) + jour - 1; // jour dans l'année
  const jEre = aEre * 365 + Math.floor(aEre / 4) - Math.floor(aEre / 100) + jAn; // jour dans la période
  const jours = ere * 146097 + jEre - 719468; // jours depuis le 1er janvier 1970
  return (((jours + 3) % 7) + 7) % 7; // le 1er janvier 1970 était un jeudi (3)
}

// Grille d'un mois pour le calendrier : semaines de 7 cases (lundi en premier), null = case vide.
export function grilleMois(annee: number, mois: number): (number | null)[][] {
  const decalage = jourSemaine(annee, mois, 1); // cases vides avant le 1er
  const cases: (number | null)[] = Array(decalage).fill(null); // début vide
  for (let j = 1; j <= joursDuMois(annee, mois); j++) cases.push(j); // les jours
  while (cases.length % 7 !== 0) cases.push(null); // complète la dernière semaine
  const semaines: (number | null)[][] = []; // résultat
  for (let k = 0; k < cases.length; k += 7) semaines.push(cases.slice(k, k + 7)); // découpe en semaines
  return semaines;
}

// Décale un instant de n mois (négatif = en arrière) en gardant un jour valide.
export function decalerMois(i: Instant, n: number): Instant {
  const total = i.annee * 12 + (i.mois - 1) + n; // mois depuis l'an 0
  const annee = Math.floor(total / 12); // nouvelle année
  const mois = total - annee * 12 + 1; // nouveau mois (1 à 12)
  return corriger({ ...i, annee, mois }); // le jour est ramené dans le mois
}
