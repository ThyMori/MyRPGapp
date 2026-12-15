// Dés de la table de jeu : choix des dés, tirage, texte du résultat. Fonctions pures (sans DOM ni Three.js), testées.
import { featFaceFromIndex, featValue, type FeatFace } from '../rules/tor'; // dé du Destin
import type { Rng } from '../rules/rng'; // fonction de tirage
import { splitD100 } from '../dice3d/percentile'; // d100 en deux d10
import type { DieKind } from '../dice3d/layout'; // type de dé de la scène 3D

// Les dés proposés. d6s = d6 à petit symbole sur le 6 (L'Anneau Unique, Year Zero Engine : on compte les 6) ; d12t = d12 de L'Anneau Unique (Œil de Sauron, rune de Gandalf).
export const TYPES_DE = ['d2', 'd4', 'd6', 'd6s', 'd8', 'd10', 'd12', 'd12t', 'd20', 'd100'] as const;
export type TypeDe = (typeof TYPES_DE)[number];

// Nombre maximal de dés lancés d'un coup (au-delà, la table serait illisible).
export const MAX_DES = 20;

// Libellé court de chaque dé.
export const LIBELLE_DE: Record<TypeDe, string> = { d2: 'D2', d4: 'D4', d6: 'D6', d6s: 'D6 ★', d8: 'D8', d10: 'D10', d12: 'D12', d12t: 'D12 Anneau', d20: 'D20', d100: 'D100' };
// Nombre de faces (le d12 de l'Anneau compte 12 faces : 1 à 10, Œil, Gandalf).
export const FACES_DE: Record<TypeDe, number> = { d2: 2, d4: 4, d6: 6, d6s: 6, d8: 8, d10: 10, d12: 12, d12t: 12, d20: 20, d100: 100 };
// Nom employé dans le texte du jet (« 3d6 »).
const NOM_JET: Record<TypeDe, string> = { d2: 'd2', d4: 'd4', d6: 'd6', d6s: 'd6★', d8: 'd8', d10: 'd10', d12: 'd12', d12t: 'd12 Anneau', d20: 'd20', d100: 'd100' };

// Un choix : combien de dés de chaque type.
export type Choix = Partial<Record<TypeDe, number>>;

// Remet un choix lu du stockage (ou construit à la main) en ordre : types connus, entiers, au plus MAX_DES dés au total.
export function nettoyerChoix(brut: unknown): Choix {
  const o = typeof brut === 'object' && brut !== null ? (brut as Record<string, unknown>) : {}; // objet ou vide
  const choix: Choix = {}; // résultat
  let reste = MAX_DES; // places restantes
  for (const t of TYPES_DE) {
    const v = Number(o[t]); // nombre demandé
    if (!Number.isInteger(v) || v < 1 || reste < 1) continue; // ignoré
    choix[t] = Math.min(v, reste); // plafonné
    reste -= choix[t]!; // places prises
  }
  return choix; // choix propre
}

// Nombre total de dés d'un choix.
export function nombreDeDes(c: Choix): number {
  return TYPES_DE.reduce((n, t) => n + (c[t] ?? 0), 0); // somme
}

// Ajoute (delta > 0) ou retire (delta < 0) des dés d'un type ; refuse de dépasser MAX_DES. Rend un nouveau choix.
export function modifierChoix(c: Choix, t: TypeDe, delta: number): Choix {
  const actuel = c[t] ?? 0; // nombre actuel
  const place = MAX_DES - nombreDeDes(c) + actuel; // maximum pour ce type
  const nouveau = Math.max(0, Math.min(actuel + delta, place)); // nombre voulu, borné
  const suite: Choix = { ...c }; // copie
  if (nouveau === 0) delete suite[t]; else suite[t] = nouveau; // met à jour
  return suite;
}

// Un dé tiré. valeur = nombre pris dans le total (d12 de l'Anneau : Œil 0, Gandalf 12, comme dans les règles de l'app) ; face = ce qui est écrit sur la face du d12 de l'Anneau.
export interface DeTire {
  type: TypeDe; // type de dé
  valeur: number; // valeur numérique
  face?: FeatFace; // d12 de l'Anneau : face exacte
}

// Tire les dés d'un choix (dans l'ordre de TYPES_DE). Le hasard vient de `rng` (cryptoRng en vrai).
export function tirer(c: Choix, rng: Rng): DeTire[] {
  const des: DeTire[] = []; // résultat
  for (const t of TYPES_DE) {
    for (let i = 0; i < (c[t] ?? 0); i++) {
      if (t === 'd12t') { const face = featFaceFromIndex(rng(12)); des.push({ type: t, valeur: featValue(face), face }); } // Destin
      else des.push({ type: t, valeur: rng(FACES_DE[t]) + 1 }); // 1 à n
    }
  }
  return des;
}

// Ce que la scène 3D doit montrer : un type de dé et une face pour chacun (le d100 = deux d10 : dizaines puis unités ; d10 : 10 s'écrit « 0 »).
export function planDe3d(des: DeTire[]): { kinds: DieKind[]; faces: FeatFace[] } {
  const kinds: DieKind[] = []; // types
  const faces: FeatFace[] = []; // faces
  for (const d of des) {
    switch (d.type) {
      case 'd100': { const { tens, units } = splitD100(d.valeur); kinds.push('tens', 'units'); faces.push(tens, units); break; } // deux d10
      case 'd10': kinds.push('units'); faces.push(d.valeur % 10); break; // 10 → 0
      case 'd12t': kinds.push('feat'); faces.push(d.face ?? 1); break; // dé du Destin
      case 'd6s': kinds.push('success'); faces.push(d.valeur); break; // d6 à symbole
      default: kinds.push(d.type); faces.push(d.valeur); // d2, d4, d6, d8, d20
    }
  }
  return { kinds, faces };
}

// Texte d'une valeur de dé.
function texteValeur(d: DeTire): string {
  if (d.face === 'eye') return 'Œil'; // Œil de Sauron
  if (d.face === 'gandalf') return 'Gandalf'; // rune de Gandalf
  return String(d.valeur); // un nombre
}

// Résumé d'un jet.
export interface Resume {
  lignes: string[]; // une ligne par type de dé (« 3d6 : 4 + 2 + 5 = 11 »)
  total: number; // somme de tous les dés
  six: number | null; // nombre de 6 sur les d6 à symbole (null s'il n'y en a pas)
  jet: string; // texte compact pour le carnet Lonelog (« 3d6=4,2,5 ; d12 Anneau=Œil = 15 »)
}

// Résume un tirage.
export function resumer(des: DeTire[]): Resume {
  const lignes: string[] = []; // lignes affichées
  const morceaux: string[] = []; // morceaux du texte du carnet
  for (const t of TYPES_DE) {
    const groupe = des.filter((d) => d.type === t); // dés de ce type
    if (groupe.length === 0) continue; // aucun
    const somme = groupe.reduce((n, d) => n + d.valeur, 0); // somme du groupe
    const nom = `${groupe.length > 1 ? groupe.length : ''}${NOM_JET[t]}`; // « 3d6 »
    lignes.push(`${nom} : ${groupe.map(texteValeur).join(' + ')}${groupe.length > 1 ? ` = ${somme}` : ''}`); // ligne
    morceaux.push(`${nom}=${groupe.map(texteValeur).join(',')}`); // morceau du carnet
  }
  const total = des.reduce((n, d) => n + d.valeur, 0); // total général
  const sixes = des.filter((d) => d.type === 'd6s'); // d6 à symbole
  const six = sixes.length > 0 ? sixes.filter((d) => d.valeur === 6).length : null; // nombre de 6
  const fin = [`= ${total}`, six !== null ? `${six} six` : ''].filter(Boolean).join(' ; '); // fin du texte du carnet
  return { lignes, total, six, jet: `${morceaux.join(' ')} ${fin}`.trim() };
}

// Lit un dé tapé à la main (mode « dés réels »). Rend le dé, ou null si le texte est invalide. Sur le d12 de l'Anneau : 1 à 10, « O » = Œil, « G » = Gandalf.
export function lireDeTable(t: TypeDe, texte: string): DeTire | null {
  const s = texte.trim().toLowerCase(); // texte nettoyé
  if (t === 'd12t') {
    if (s === 'o' || s === 'oeil' || s === 'œil') return { type: t, valeur: featValue('eye'), face: 'eye' }; // Œil
    if (s === 'g' || s === 'gandalf') return { type: t, valeur: featValue('gandalf'), face: 'gandalf' }; // Gandalf
    const n = /^\d+$/.test(s) ? Number(s) : NaN; // nombre
    return n >= 1 && n <= 10 ? { type: t, valeur: n, face: n } : null; // 1 à 10
  }
  const n = /^\d+$/.test(s) ? Number(s) : NaN; // nombre entier
  return n >= 1 && n <= FACES_DE[t] ? { type: t, valeur: n } : null; // dans les bornes
}
