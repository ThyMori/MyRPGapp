// Notation Lonelog (v1.3.0 + add-ons combat et ressources) : lecture d'une ligne du chat. Pur, sans DOM, sérialisable. Le texte de la ligne reste la source de vérité ; ici on ne fait que le reconnaître (affichage, export). Spécification : Lonelog de Roberto Bisceglie (CC BY-SA 4.0), traduction française d'Eilir Mistwind ; aucun texte du PDF n'est copié ici.

import type { JetChat } from './chat'; // jets du chat

// Les genres de lignes reconnus.
export type TypeLigne =
  | 'action' // @ ce que fait le personnage (ou @(Nom) pour un autre acteur)
  | 'question' // ? question posée à l'oracle
  | 'jet' // d: jet de mécanique
  | 'resultat' // -> résolution (dés ou oracle)
  | 'consequence' // => conséquence
  | 'scene' // S1 *lieu* (aussi S5a, S7.1, T1-S2)
  | 'meta' // ( note hors fiction )
  | 'dialogue' // N (Garde) : "…" ou PJ : "…"
  | 'table' // tbl: tirage dans une table
  | 'generateur' // gen: générateur à plusieurs axes
  | 'tour' // Rd1, Rd2… (add-on combat)
  | 'bloc' // [COMBAT] [/COMBAT] [RESOURCES] [/RESOURCES] ou lignes --- ---
  | 'balises' // ligne faite seulement de balises
  | 'texte'; // tout le reste : parole ou narration

// Une balise entre crochets : [N:Jonah|amical|blessé], [Horloge:Rituel 5/12], [#N:Jonah]…
export interface Balise {
  genre: string; // « N », « L », « E », « Fil », « PJ », « F », « Inv », « Horloge »… (normalisé, voir GENRES)
  nom: string; // premier champ (le nom de l'élément)
  champs: string[]; // les champs suivants, séparés par |
  reference: boolean; // [#N:…] : renvoie à un élément déjà défini
  progression?: { actuel: number; total: number }; // « 3/6 » lu dans le nom ou un champ (horloges, pistes, événements)
  brut: string; // le texte d'origine, crochets compris
}

// Un morceau d'une ligne : du texte ou une balise.
export type Segment = { texte: string } | { balise: Balise };

// Une ligne reconnue.
export interface LigneLonelog {
  type: TypeLigne; // genre de ligne
  symbole: string; // ce qui est affiché dans la marge (« @ », « ? », « d: »…), vide pour du texte
  acteur?: string; // @(Nom) : l'acteur qui n'est pas le personnage
  scene?: { identifiant: string; lieu: string }; // pour une scène : « S5a », « Taverne, soir »
  combat?: boolean; // pour une scène : « [COMBAT] » dans l'en-tête (toute la scène est un combat)
  tour?: number; // pour Rd# : le numéro de la manche
  ton: 'ok' | 'ko' | 'mitige' | null; // issue lue dans une résolution (succès, échec…), sinon null
  corps: string; // la ligne sans son symbole
  segments: Segment[]; // le corps découpé (texte et balises)
}

// Les genres de balise connus, avec leur nom normalisé (anglais et français). Les autres genres sont gardés tels quels.
const GENRES: Record<string, string> = {
  n: 'N', l: 'L', e: 'E', fil: 'Fil', thread: 'Fil', pj: 'PJ', pc: 'PJ', f: 'F', inv: 'Inv', wealth: 'Wealth', richesse: 'Wealth',
  horloge: 'Horloge', clock: 'Horloge', piste: 'Piste', track: 'Piste', compteur: 'Compteur', timer: 'Compteur',
};

// Un nombre « 3/6 » dans un texte.
function lireProgression(texte: string): { actuel: number; total: number } | undefined {
  const m = /(\d+)\s*\/\s*(\d+)/.exec(texte);
  if (!m) return undefined;
  const total = Number(m[2]);
  return total > 0 ? { actuel: Number(m[1]), total } : undefined;
}

// Lit le contenu d'une balise (ce qu'il y a entre les crochets, sans le #) ; null si ce n'en est pas une.
function lireBalise(interieur: string, brut: string): Balise | null {
  const m = /^(#?)([A-Za-zÀ-ÿ]{1,12}):\s*(.*)$/.exec(interieur);
  if (!m) return null;
  const genre = GENRES[m[2].toLowerCase()] ?? m[2];
  const parts = m[3].split('|').map((p) => p.trim());
  const nom = parts[0] ?? '';
  const champs = parts.slice(1).filter((p) => p !== '');
  const prog = lireProgression(nom) ?? champs.map(lireProgression).find((p) => p !== undefined);
  return { genre, nom: nom.replace(/\s*\d+\s*\/\s*\d+\s*$/, '') || nom, champs, reference: m[1] === '#', ...(prog ? { progression: prog } : {}), brut };
}

// Découpe un texte en morceaux de texte et balises ; un crochet qui n'est pas une balise reste du texte.
export function decouperBalises(texte: string): Segment[] {
  const res: Segment[] = [];
  const re = /\[([^\[\]]*)\]/g;
  let dernier = 0;
  for (let m = re.exec(texte); m !== null; m = re.exec(texte)) {
    const b = lireBalise(m[1].trim(), m[0]);
    if (!b) continue; // pas une balise : on laisse dans le texte
    if (m.index > dernier) res.push({ texte: texte.slice(dernier, m.index) });
    res.push({ balise: b });
    dernier = m.index + m[0].length;
  }
  if (dernier < texte.length) res.push({ texte: texte.slice(dernier) });
  return res;
}

// L'issue d'une résolution d'après les mots employés : bon, mauvais, mitigé (« Oui, mais… »), ou rien.
export function tonDe(texte: string): 'ok' | 'ko' | 'mitige' | null {
  const t = texte.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); // sans accents
  if (/\b(mais|but|partiel|partial|mitige)\b/.test(t)) return 'mitige'; // « Oui, mais… », « Non, but… », succès partiel
  if (/\b(echec|echoue|rate|manque|fail|miss|non|no)\b/.test(t) || /≤|<=/.test(t)) return 'ko';
  if (/\b(succes|reussite|reussi|reussit|hit|success|strong|oui|yes|touche)\b/.test(t) || /≥|>=/.test(t)) return 'ok';
  if (t.trim() === 's') return 'ok'; // raccourci S (succès)
  if (t.trim() === 'f') return 'ko'; // raccourci F (échec)
  return null;
}

// Une ligne sans symbole : parole ou narration.
function texteSimple(ligne: string): LigneLonelog {
  return { type: 'texte', symbole: '', ton: null, corps: ligne, segments: decouperBalises(ligne) };
}

// Reconnaît une ligne Lonelog. Une ligne sans symbole est du texte (parole ou narration).
export function analyserLigne(brut: string): LigneLonelog {
  const ligne = brut.trim();
  const fait = (type: TypeLigne, symbole: string, corps: string, extra: Partial<LigneLonelog> = {}): LigneLonelog =>
    ({ type, symbole, ton: null, corps, segments: decouperBalises(corps), ...extra });
  if (ligne === '') return texteSimple('');
  // Scène : S1 *lieu*, S5a, S7.1, T2-S3 ; l'étoile fermante est facultative en cours de frappe.
  const sc = /^((?:T\d+-)?S\d+(?:[a-z]|\.\d+)?)(?:\s+\*(.*?)\*?)?\s*(\[COMBAT\])?$/i.exec(ligne);
  if (sc) {
    const id = sc[1].replace(/^t/i, 'T').replace(/s(?=\d)/i, 'S'); // T et S en majuscules
    const lieu = (sc[2] ?? '').trim();
    return fait('scene', id, lieu, { scene: { identifiant: id, lieu }, ...(sc[3] ? { combat: true } : {}), segments: lieu ? [{ texte: lieu }] : [] });
  }
  // Blocs : [COMBAT] [/COMBAT] [RESOURCES] [/RESOURCES], séparateurs --- COMBAT --- ou ---
  if (/^\[\/?(COMBAT|RESOURCES)\]$/i.test(ligne) || /^\\?---(\s.*\s---)?$/.test(ligne) || /^---\s.*---$/.test(ligne)) return fait('bloc', '', ligne, { segments: [{ texte: ligne }] });
  // Manche de combat : Rd3, Rd3 Roster: …
  const rd = /^Rd\s*(\d+)\b\s*(.*)$/i.exec(ligne);
  if (rd) return fait('tour', `Rd${rd[1]}`, rd[2], { tour: Number(rd[1]) });
  // Note méta : ( … )
  if (/^\(.*\)?$/.test(ligne)) return fait('meta', '', ligne.replace(/^\(\s*/, '').replace(/\s*\)$/, ''), { segments: [{ texte: ligne.replace(/^\(\s*/, '').replace(/\s*\)$/, '') }] });
  // Action : @ ou @(Nom)
  const ac = /^@(?:\(([^)]*)\))?\s*(.*)$/.exec(ligne);
  if (ac) return fait('action', ac[1] !== undefined ? `@(${ac[1]})` : '@', ac[2], ac[1] !== undefined ? { acteur: ac[1].trim() } : {});
  if (ligne.startsWith('?')) return fait('question', '?', ligne.slice(1).trim());
  const jet = /^d:\s*(.*)$/i.exec(ligne);
  if (jet) return fait('jet', 'd:', jet[1], { ton: tonDe(jet[1].includes('->') ? jet[1].slice(jet[1].indexOf('->') + 2) : jet[1]) });
  if (ligne.startsWith('->')) { const c = ligne.slice(2).trim(); return fait('resultat', '->', c, { ton: tonDe(c) }); }
  if (ligne.startsWith('=>')) return fait('consequence', '=>', ligne.slice(2).trim());
  const tb = /^tbl:\s*(.*)$/i.exec(ligne);
  if (tb) return fait('table', 'tbl:', tb[1]);
  const gn = /^gen:\s*(.*)$/i.exec(ligne);
  if (gn) return fait('generateur', 'gen:', gn[1]);
  // Dialogue : N (Garde) : "…" ou PJ : "…"
  const di = /^(N|PJ)\s*(?:\(([^)]*)\))?\s*:\s*(.*)$/.exec(ligne);
  if (di) return fait('dialogue', di[2] ? `${di[1]} (${di[2]})` : di[1], di[3], { acteur: di[2]?.trim() || undefined });
  // Dialogue direct : une réplique entre guillemets (celle du locuteur du message)
  if (/^["«“]/.test(ligne)) return fait('dialogue', '“”', ligne, {});
  // Une ligne faite seulement de balises
  const segs = decouperBalises(ligne);
  if (segs.length > 0 && segs.every((s) => 'balise' in s || s.texte.trim() === '')) return { type: 'balises', symbole: '', ton: null, corps: ligne, segments: segs.filter((s) => 'balise' in s) };
  return texteSimple(ligne);
}

// La ligne reconnue pour chaque ligne d'un message (un message peut avoir plusieurs lignes).
export function analyserTexte(texte: string): LigneLonelog[] {
  return texte.split('\n').filter((l) => l.trim() !== '').map(analyserLigne);
}

// Les symboles de la rangée de touches, dans l'ordre.
export const TOUCHES_LONELOG: readonly { symbole: string; aide: string }[] = [
  { symbole: '@', aide: 'Action du personnage' },
  { symbole: '?', aide: "Question à l'oracle" },
  { symbole: 'd:', aide: 'Jet de mécanique' },
  { symbole: '->', aide: 'Résultat (dés ou oracle)' },
  { symbole: '=>', aide: 'Conséquence' },
];

// Met un symbole au début d'une ligne en cours d'écriture : il remplace celui qui y était déjà.
export function avecSymbole(texte: string, symbole: string): string {
  const reste = texte.replace(/^\s*(?:@(?:\([^)]*\))?|\?|d:|->|=>|tbl:|gen:)\s*/i, '');
  return `${symbole} ${reste}`;
}

// Le numéro de scène suivant d'après l'historique : S1 au départ ; sinon le plus grand numéro vu + 1.
export function prochaineScene(textes: readonly string[]): string {
  let max = 0;
  for (const t of textes) for (const l of t.split('\n')) {
    const m = /^S(\d+)(?:[a-z]|\.\d+)?\s*\*/i.exec(l.trim());
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `S${max + 1}`;
}

// La ligne Lonelog d'un jet de dés : « d: D20 : 17, Modificateur : +2 = 19 -> Réussite ».
export function ligneDuJet(jet: JetChat): string {
  const detail = jet.lignes.map((l) => l.replace(/\s+/g, ' ').trim()).filter((l) => l !== '').join(', ');
  const base = `d: ${detail}${detail ? ' ' : ''}= ${jet.total}`;
  return jet.verdict ? `${base} -> ${jet.verdict.texte}` : base;
}
