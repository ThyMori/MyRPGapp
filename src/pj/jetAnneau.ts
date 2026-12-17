// Jet de compétence de L'Anneau Unique (2e édition) : dés à lancer et lecture du résultat. Pur, sans DOM.
// ⚠ Règles à confirmer avec le livre (voir README) : Œil = 0 et Gandalf = 12 sur le dé du Destin, runes = 6 des dés de Maîtrise, Épuisé : 1 à 3 comptent 0, Œil + Mélancolique = échec automatique.
import { COMBAT, COMPETENCES } from './anneauDonnees'; // listes de compétences
import { srAttribut, type FicheAnneau } from './anneau'; // fiche et SR
import { texteModif, tirerUn, type DeTire, type ModeJet } from '../table/des'; // dés

export const SEUIL_EPUISE = 3; // Épuisé : un dé de Maîtrise de 1 à 3 compte pour 0
export const FACE_RUNE = 6; // face du dé de Maîtrise qui porte la rune
export const MAITRISE_MAX = 6; // un rang de compétence va de 0 à 6

// Ce qu'il faut savoir d'une compétence de la fiche pour la lancer.
export interface ParamsJet {
  nom: string; // nom de la compétence
  rang: number; // nombre de dés de Maîtrise
  sr: number; // seuil de réussite (SR de l'attribut ; Corps pour le combat)
  epuise: boolean; // état Épuisé de la fiche
  melancolique: boolean; // état Mélancolique de la fiche
}

// Les paramètres d'une compétence (commune ou de combat) ; null si elle n'existe pas.
export function parametresJet(f: FicheAnneau, id: string): ParamsJet | null {
  const commune = COMPETENCES.find((c) => c.id === id);
  const combat = COMBAT.find((c) => c.id === id);
  if (!commune && !combat) return null;
  const rang = commune ? f.competences[id]?.rang ?? 0 : f.combat[id] ?? 0;
  return { nom: (commune ?? combat)?.nom ?? id, rang: Math.max(0, Math.min(MAITRISE_MAX, rang)), sr: srAttribut(f, commune ? commune.attr : 'corps'), epuise: f.epuise === true, melancolique: f.melancolique === true };
}

// Tire les dés : un dé du Destin (D12 Anneau ; deux si favorisé / défavorisé, un seul est retenu, l'autre est marqué écarté) puis un dé de Maîtrise (D6 runes) par rang.
export function desJetAnneau(rang: number, mode: ModeJet, rng: () => number): DeTire[] {
  const a = tirerUn('d12a', rng);
  const des: DeTire[] = [];
  if (mode === 'normal') des.push(a);
  else {
    const b = tirerUn('d12a', rng);
    const rangDe = (d: DeTire): number => (d.face === 11 ? -1 : d.face); // l'Œil est la pire face, Gandalf (12) la meilleure
    const garderB = mode === 'adv' ? rangDe(b) > rangDe(a) : rangDe(b) < rangDe(a); // égalité : le premier reste
    des.push(garderB ? { ...a, ecarte: true } : a, garderB ? b : { ...b, ecarte: true });
  }
  for (let i = 0; i < Math.max(0, Math.min(MAITRISE_MAX, rang)); i++) des.push(tirerUn('d6s', rng));
  return des;
}

// Lecture d'un jet.
export interface ResultatJet { lignes: string[]; total: number; reussi: boolean; niveau: 'echec' | 'reussite' | 'grande' | 'extraordinaire' }

const texteDestin = (d: DeTire): string => (d.face === 11 ? 'Œil (0)' : d.face === 12 ? 'Gandalf (12)' : String(d.face)); // face du dé du Destin

// Lit les dés tirés par desJetAnneau : total, runes, réussite contre le SR.
export function evaluerJetAnneau(des: readonly DeTire[], p: ParamsJet, mode: ModeJet = 'normal', modif = 0): ResultatJet {
  const destins = des.filter((d) => d.type === 'd12a');
  const garde = destins.find((d) => !d.ecarte) ?? destins[0];
  const maitrise = des.filter((d) => d.type === 'd6s');
  const oeil = garde?.face === 11, gandalf = garde?.face === 12;
  const valeurs = maitrise.map((d) => (p.epuise && d.face <= SEUIL_EPUISE ? 0 : d.face));
  const runes = maitrise.filter((d) => d.face === FACE_RUNE).length;
  const total = (garde ? garde.valeur : 0) + valeurs.reduce((n, v) => n + v, 0) + modif;
  const echecAuto = oeil && p.melancolique;
  const reussi = !echecAuto && (gandalf || total >= p.sr);
  const niveau = !reussi ? 'echec' : runes >= 2 ? 'extraordinaire' : runes === 1 ? 'grande' : 'reussite';
  const lignes = [`${p.nom} · rang ${p.rang} · SR ${p.sr}`];
  if (garde) {
    const entete = mode === 'adv' ? 'Dé du Destin (favorisé)' : mode === 'dis' ? 'Dé du Destin (défavorisé)' : 'Dé du Destin';
    lignes.push(destins.length > 1 ? `${entete} : ${destins.map(texteDestin).join(' et ')} → ${texteDestin(garde)}` : `${entete} : ${texteDestin(garde)}`);
  }
  if (maitrise.length > 0) lignes.push(`${maitrise.length} dé${maitrise.length > 1 ? 's' : ''} de Maîtrise : ${maitrise.map((d, i) => `${d.face === FACE_RUNE ? '6 ᚱ' : String(d.face)}${valeurs[i] !== d.face ? ' (0)' : ''}`).join(' + ')}`);
  if (p.epuise && maitrise.some((d) => d.face <= SEUIL_EPUISE)) lignes.push('Épuisé : les 1 à 3 comptent pour 0');
  if (echecAuto) lignes.push('Mélancolique : l’Œil est un échec automatique');
  if (modif !== 0) lignes.push(`Modificateur : ${texteModif(modif)}`);
  const mot = { echec: echecAuto ? 'Échec automatique' : 'Échec', reussite: 'Réussite', grande: 'Grande réussite (1 rune)', extraordinaire: `Réussite extraordinaire (${runes} runes)` }[niveau];
  lignes.push(mot);
  return { lignes, total, reussi, niveau };
}
