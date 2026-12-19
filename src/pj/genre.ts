// Genre du personnage : accord au féminin des vocations, cultures, particularités et défauts de la fiche.
// Les listes de règles restent écrites au masculin ; seule l'écriture sur la fiche s'accorde.
export type Genre = 'm' | 'f' | 'n'; // masculin (par défaut), féminin ou non genré (écriture à point médian : Érudit·e)

// Formes féminines (clé = forme masculine). Les noms identiques aux deux genres (Capitaine, Fier…) n'ont pas d'entrée.
export const FEMININ: Record<string, string> = {
  // Vocations
  'Champion': 'Championne', 'Chasseur de Trésors': 'Chasseuse de Trésors', 'Érudit': 'Érudite', 'Messager': 'Messagère', 'Protecteur': 'Protectrice',
  // Cultures (noms de peuples, au pluriel)
  'Hommes de Bree': 'Femmes de Bree', 'Nains du Peuple de Durin': 'Naines du Peuple de Durin', 'Rôdeurs du Nord': 'Rôdeuses du Nord',
  // Particularités des cultures
  'Beau': 'Belle', 'Courageux': 'Courageuse', 'Entêté': 'Entêtée', 'Fier': 'Fière', 'Généreux': 'Généreuse', 'Grand': 'Grande', 'Impétueux': 'Impétueuse', 'Passionné': 'Passionnée',
  'Circonspect': 'Circonspecte', 'Jovial': 'Joviale', 'Majestueux': 'Majestueuse', 'Patient': 'Patiente', 'Subtil': 'Subtile', 'Curieux': 'Curieuse', 'Loyal': 'Loyale', 'Malin': 'Maligne', 'Secret': 'Secrète',
  // Défauts
  'Amer': 'Amère', 'Arrogant': 'Arrogante', 'Présomptueux': 'Présomptueuse', 'Rancunier': 'Rancunière', 'Brutal': 'Brutale', 'Cruel': 'Cruelle', 'Meurtrier': 'Meurtrière',
  'Suspicieux': 'Suspicieuse', 'Voleur': 'Voleuse', 'Hautain': 'Hautaine', 'Méprisant': 'Méprisante', 'Calculateur': 'Calculatrice', 'Fainéant': 'Fainéante', 'Distrait': 'Distraite',
  'Indifférent': 'Indifférente', 'Poltron': 'Poltronne', 'Troublé': 'Troublée', 'Hésitant': 'Hésitante', 'Honteux': 'Honteuse', 'Craintif': 'Craintive',
};

// Normalisation brute (sans accord) : minuscules, sans accents ni apostrophes typographiques.
const brut = (t: string): string => t.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’`]/g, "'").trim().toLowerCase();

// Formes non genrées à la main quand la règle générale (masculin + point médian + fin du féminin) ne donne pas une forme lisible.
const NEUTRE_A_LA_MAIN: Record<string, string> = {
  'Beau': 'Beau·belle', 'Malin': 'Malin·igne', 'Calculateur': 'Calculateur·rice', 'Protecteur': 'Protecteur·rice', 'Poltron': 'Poltron·ne',
  'Hommes de Bree': 'Hommes·Femmes de Bree', 'Nains du Peuple de Durin': 'Nains·Naines du Peuple de Durin', 'Rôdeurs du Nord': 'Rôdeurs·Rôdeuses du Nord',
  'Chasseur de Trésors': 'Chasseur·se de Trésors', 'Craintif': 'Craintif·ve',
};
// Forme non genrée : « Érudit·e », « Courageux·se », « Fier·ère » (masculin, point médian, fin du féminin).
const neutreDe = (m: string, f: string): string => {
  const a = NEUTRE_A_LA_MAIN[m]; if (a !== undefined) return a; // forme faite à la main
  let k = 0; while (k < m.length && k < f.length && m[k] === f[k]) k++; // début commun
  return `${m}·${f.slice(k)}`; // fin propre au féminin
};
interface Formes { m: string; f: string; n: string } // les trois écritures d'un même nom
const TOUT = Object.entries(FEMININ).map(([m, f]): Formes => ({ m, f, n: neutreDe(m, f) })); // toutes les paires
const PAR_FORME = new Map<string, Formes>(); // n'importe quelle écriture normalisée → ses trois formes
for (const x of TOUT) for (const w of [x.m, x.f, x.n]) PAR_FORME.set(brut(w), x);

// Forme masculine (normalisée) d'un nom, quelle que soit son écriture : sert à comparer.
export const masculinNormalise = (t: string): string => { const n = brut(t); const x = PAR_FORME.get(n); return x === undefined ? n : brut(x.m); };

// Accorde UN nom (avec sa précision éventuelle : « Connaissance des ennemis (Orques) ») ; un nom inconnu reste tel quel.
export function accorder(nom: string, genre: Genre): string {
  const m = /^(.*?)(\s*\([^)]*\))?\s*$/.exec(nom); const base = m?.[1] ?? nom; const suite = m?.[2] ?? ''; // nom + précision
  const x = PAR_FORME.get(brut(base)); if (x === undefined) return nom; // inconnu ou invariable : inchangé
  return `${x[genre]}${suite}`;
}

// Accorde un champ entier (éléments séparés par des virgules) : les saisies libres restent intactes.
export const accorderTexte = (valeur: string, genre: Genre): string => valeur.split(',').map((e) => { const t = e.trim(); return t === '' ? t : accorder(t, genre); }).filter((e) => e !== '').join(', ');
