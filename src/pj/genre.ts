// Genre du personnage : accord au féminin des vocations, cultures, particularités et défauts de la fiche.
// Les listes de règles restent écrites au masculin ; seule l'écriture sur la fiche s'accorde.
export type Genre = 'm' | 'f'; // masculin (par défaut) ou féminin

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
const VERS_FEM = new Map(Object.entries(FEMININ).map(([m, f]) => [brut(m), f] as const)); // masculin normalisé → féminin
const VERS_MASC = new Map(Object.entries(FEMININ).map(([m, f]) => [brut(f), m] as const)); // féminin normalisé → masculin

// Forme masculine (normalisée) d'un nom, qu'il soit écrit au masculin ou au féminin : sert à comparer.
export const masculinNormalise = (t: string): string => { const n = brut(t); const m = VERS_MASC.get(n); return m === undefined ? n : brut(m); };

// Accorde UN nom (avec sa précision éventuelle : « Connaissance des ennemis (Orques) ») ; un nom inconnu reste tel quel.
export function accorder(nom: string, genre: Genre): string {
  const m = /^(.*?)(\s*\([^)]*\))?\s*$/.exec(nom); const base = m?.[1] ?? nom; const suite = m?.[2] ?? ''; // nom + précision
  const n = brut(base);
  const nouveau = genre === 'f' ? (VERS_FEM.get(n) ?? (VERS_MASC.has(n) ? base : undefined)) : VERS_MASC.get(n); // forme voulue si connue
  return nouveau === undefined ? nom : `${nouveau}${suite}`;
}

// Accorde un champ entier (éléments séparés par des virgules) : les saisies libres restent intactes.
export const accorderTexte = (valeur: string, genre: Genre): string => valeur.split(',').map((e) => { const t = e.trim(); return t === '' ? t : accorder(t, genre); }).filter((e) => e !== '').join(', ');
