// Calculs de la fiche BRP : valeurs dérivées, chances de réussite, jets et progression. Logique pure, testée.
// Les seuils (spécial = 1/5, critique = 1/20, bonus aux dégâts) sont écrits de mémoire : À VÉRIFIER avec le livre de base.
import type { Rng } from '../rules/rng'; // fonction de tirage
import { CARACS, COMPETENCES, type Base, type BrpChar, type CaracId, type CompDef } from './model'; // modèle

// Points de vie maximum : moyenne de CON et TAI, arrondie au-dessus.
export function pvMax(c: BrpChar): number {
  return Math.ceil((c.caracs.con + c.caracs.tai) / 2); // (CON + TAI) / 2
}

// Points de pouvoir maximum : égal au POU.
export function ppMax(c: BrpChar): number {
  return c.caracs.pou; // POU
}

// Bonus aux dégâts d'après FOR + TAI.
export function bonusDegats(c: BrpChar): string {
  const t = c.caracs.for + c.caracs.tai; // total FOR + TAI
  if (t <= 12) return '−1d4'; // faible
  if (t <= 24) return '0'; // moyen
  if (t <= 32) return '+1d4'; // fort
  if (t <= 40) return '+1d6'; // très fort
  return `+${2 + Math.floor((t - 41) / 16)}d6`; // colosse : un dé de plus tous les 16 points
}

// Chance de base d'une compétence.
export function valeurBase(b: Base, caracs: Record<CaracId, number>): number {
  return 'fixe' in b ? b.fixe : caracs[b.carac] * b.mult; // fixe, ou multiple d'une caractéristique
}

// Une ligne de compétence prête à afficher (liste ou perso).
export interface LigneComp {
  id: string; // identifiant
  label: string; // nom
  famille: string; // rubrique
  base: number; // chance de base
  ajout: number; // points ajoutés
  total: number; // chance totale (au plus 100 ; on peut dépasser 100 pour les maîtres, mais la chance de jet reste plafonnée par le dé)
  coche: boolean; // marquée pour la progression
  perso: boolean; // ajoutée par le joueur
}

// Toutes les lignes de compétences d'une fiche, dans l'ordre : liste d'abord, puis les compétences personnelles.
export function lignes(c: BrpChar): LigneComp[] {
  const liste = COMPETENCES.map((d: CompDef) => {
    const e = c.comps[d.id] ?? { ajout: 0, coche: false }; // état (neuf si absent)
    const base = valeurBase(d.base, c.caracs); // base calculée
    return { id: d.id, label: d.label, famille: d.famille, base, ajout: e.ajout, total: base + e.ajout, coche: e.coche, perso: false }; // ligne
  });
  const perso = c.perso.map((p) => ({ id: p.id, label: p.label, famille: p.famille, base: p.base, ajout: p.ajout, total: p.base + p.ajout, coche: p.coche, perso: true })); // lignes personnelles
  return [...liste, ...perso];
}

// Issue d'un jet de d100.
export type Issue = 'critique' | 'special' | 'reussite' | 'echec' | 'maladresse';

export const LIBELLES: Record<Issue, string> = { critique: 'réussite critique', special: 'réussite spéciale', reussite: 'réussite', echec: 'échec', maladresse: 'maladresse' }; // textes français

// Issue d'un dé (1 à 100) face à une chance totale.
export function issue(de: number, total: number): Issue {
  const chance = Math.max(0, total); // chance non négative
  const maladroit = de === 100 || (de >= 96 && chance < 50); // 00 toujours ; 96 et plus si la compétence est faible
  if (maladroit && de > chance) return 'maladresse'; // maladresse seulement si le jet rate
  if (de <= Math.max(1, Math.floor(chance / 20))) return 'critique'; // 1/20 de la chance (au moins 01)
  if (de <= Math.max(1, Math.floor(chance / 5))) return 'special'; // 1/5 de la chance
  if (de <= chance || de <= 5) return 'reussite'; // sous la chance ; 01 à 05 réussit toujours
  return 'echec'; // sinon raté
}

// Vrai si l'issue est une réussite.
export function reussi(i: Issue): boolean {
  return i === 'critique' || i === 'special' || i === 'reussite'; // trois niveaux de réussite
}

// Lance un d100 (1 à 100).
export function d100(rng: Rng): number {
  return rng(100) + 1; // 0..99 devient 1..100
}

// Résultat de la progression de la veillée pour une compétence.
export interface Progres {
  label: string; // compétence
  de: number; // dé lancé
  gain: number; // points gagnés (0 si le dé est sous la chance)
}

// Progression à la veillée : pour chaque compétence cochée, d100 ; au-dessus de la chance totale, elle gagne 1d6 (1d3 à partir de 75). Les coches sont effacées.
export function progresser(c: BrpChar, rng: Rng): { fiche: BrpChar; resultats: Progres[] } {
  const resultats: Progres[] = []; // ce qui s'est passé
  const gagner = (label: string, total: number): number => {
    const de = d100(rng); // dé de progression
    const gain = de > total || de >= 96 ? (total >= 75 ? rng(3) + 1 : rng(6) + 1) : 0; // gain éventuel
    resultats.push({ label, de, gain }); // note le résultat
    return gain;
  };
  const comps = { ...c.comps }; // copie des états
  for (const d of COMPETENCES) {
    const e = comps[d.id]; // état de la compétence
    if (!e || !e.coche) continue; // pas cochée : rien
    const total = valeurBase(d.base, c.caracs) + e.ajout; // chance actuelle
    comps[d.id] = { ajout: e.ajout + gagner(d.label, total), coche: false }; // gain puis coche effacée
  }
  const perso = c.perso.map((p) => (p.coche ? { ...p, ajout: p.ajout + gagner(p.label, p.base + p.ajout), coche: false } : p)); // idem pour les compétences perso
  return { fiche: { ...c, comps, perso }, resultats };
}

// Libellé court d'une caractéristique, pour l'affichage.
export function courtDe(id: CaracId): string {
  return CARACS.find((x) => x.id === id)?.court ?? id; // sigle
}
