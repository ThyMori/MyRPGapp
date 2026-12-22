// Ligne « d: » du chat : lire ce que Thierry tape (« d: 1d12fav+2d6 », « d: Intimidation +1D », « d: arc =14 »…) et préparer le jet. Pur, sans DOM : le hasard et la fiche viennent de l'appelant.
import { MAX_DES, NOM_DE, TYPES_CHOIX, resumer, texteModifDes, type DeTire, type ModeJet, type ReglagesDes, type TypeChoix } from './des'; // dés
import { appliquerModifDes, tirerAvecMode } from './modif'; // dés en plus ou en moins
import { pastillesDes, type PastilleDe, type VerdictChat } from './chat'; // étiquette du chat
import { COMBAT, COMPETENCES } from '../pj/anneauDonnees'; // compétences de L'Anneau Unique
import { desJetAnneau, evaluerJetAnneau, modeAutomatique, parametresJet, MAITRISE_MAX } from '../pj/jetAnneau'; // règles du jet de compétence
import type { FicheAnneau } from '../pj/anneau'; // fiche

// Un groupe de dés écrit tel quel : « 2d6 », « 1d12fav ».
export interface GroupeDes { n: number; faces: number; mode: ModeJet }

// Ce qui a été lu de la ligne, avant de savoir quoi lancer.
export interface AnalyseDes {
  nom: string; // le texte restant : le nom d'une compétence, ou une étiquette libre
  groupes: GroupeDes[]; // dés écrits (sans signe devant : ils sont forcés ; ou jet libre)
  bonusDes: number; // dés en plus ou en moins : « +1D », « -1d6 »
  modif: number; // points ajoutés au total : « +2 », « -1 »
  mode: ModeJet; // « fav » (adv) ou « defav » (dis) écrit seul
  direct: number | null; // « =14 » : résultat donné (dés physiques)
}

// Ce que l'appelant fournit pour préparer le jet.
export interface ContexteDes {
  rng: () => number; // hasard
  reglages: ReglagesDes; // réglages des dés (D12 Anneau, D6 runes)
  fiche?: FicheAnneau; // fiche du personnage qui parle (absente : MJ, méta, PNJ)
  position?: (idCompetence: string) => { des: number; notes: string[] }; // dés de position en combat, pour une compétence de combat
}

// Un jet prêt : les dés à jeter (vide si le résultat est donné) et l'étiquette à écrire.
export interface JetPret {
  des: DeTire[]; // dés tirés, à faire rouler dans le bac
  lignes: string[]; // détail
  total: number; // total
  pastilles: PastilleDe[]; // une par dé
  verdict?: VerdictChat; // réussite ou échec (compétence)
}

const FACES_OK: readonly number[] = TYPES_CHOIX.map((t) => Number(t.slice(1))); // 2, 4, 6, 8, 10, 12, 20, 100

// Minuscules sans accents.
export function sansAccent(s: string): string { return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }

// Lit la partie après « d: ». Une erreur est une phrase à montrer.
export function analyserLigneDes(corps: string): AnalyseDes | { erreur: string } {
  let reste = corps.replace(/−|–/g, '-').trim(); // tirets typographiques → « - »
  // « =14 » : le résultat est donné.
  let direct: number | null = null;
  const d = /=\s*(-?\d+)/.exec(reste);
  if (d) { direct = Number(d[1]); reste = (reste.slice(0, d.index) + ' ' + reste.slice(d.index + d[0].length)); }
  // Termes de dés : « +1D », « 2d6 », « 1d12fav », « -1d ». Un terme sans signe n'est pas collé à une lettre (« Discrétion » n'est pas un dé).
  const terme = /(?:([+-])|(?<![\p{L}\d]))\s*(\d*)\s*d(\d*)(defav|fav)?(?![\p{L}\d])/giu;
  const trouves: { debut: number; fin: number; signe: '+' | '-' | ''; n: number; faces: number; mode: ModeJet }[] = [];
  for (let m = terme.exec(reste); m !== null; m = terme.exec(reste)) {
    trouves.push({ debut: m.index, fin: m.index + m[0].length, signe: (m[1] as '+' | '-' | undefined) ?? '', n: m[2] === '' ? 1 : Number(m[2]), faces: m[3] === '' ? 0 : Number(m[3]), mode: m[4] === undefined ? 'normal' : sansAccent(m[4]) === 'fav' ? 'adv' : 'dis' });
  }
  let sans = ''; let pos = 0; // le texte sans les termes de dés
  for (const t of trouves) { sans += `${reste.slice(pos, t.debut)} `; pos = t.fin; }
  sans += reste.slice(pos);
  const nomPresent = /\p{L}/u.test(sans.replace(/(?<![\p{L}\d])(defav|fav)(?![\p{L}\d])/giu, '')); // y a-t-il un nom ?
  const groupes: GroupeDes[] = []; let bonusDes = 0; let force = false;
  for (const t of trouves) {
    if (t.n > MAX_DES) return { erreur: `Trop de dés : ${MAX_DES} au plus.` };
    if (t.faces === 0) { bonusDes += t.signe === '-' ? -t.n : t.n; continue; } // « +1D », « -2d » : des dés de Maîtrise en plus ou en moins
    if (t.signe === '') force = true; // le premier groupe sans signe : les dés sont écrits, ils ne dépendent plus de la fiche
    if (t.signe === '' || force || !nomPresent) {
      if (t.signe === '-') return { erreur: 'Pour retrancher des points, écris un nombre (-2) ; pour retrancher des dés, « -1D » après une compétence.' };
      groupes.push({ n: t.n, faces: t.faces, mode: t.mode });
    } else bonusDes += t.n; // « Intimidation +1d6 » : un dé de plus (la compétence n'a qu'une sorte de dé de Maîtrise)
  }
  // Points ajoutés ou retirés au total.
  let modif = 0;
  const points = /([+-])\s*(\d+)(?![\p{L}\d])/gu;
  sans = sans.replace(points, (_t, s: string, v: string) => { modif += (s === '-' ? -1 : 1) * Number(v); return ' '; });
  // « fav » et « defav » écrits seuls.
  let adv = false, dis = false;
  sans = sans.replace(/(?<![\p{L}\d])(defav|fav)(?![\p{L}\d])/giu, (_t, w: string) => { if (sansAccent(w) === 'fav') adv = true; else dis = true; return ' '; });
  const mode: ModeJet = adv && dis ? 'normal' : adv ? 'adv' : dis ? 'dis' : 'normal';
  const nom = sans.replace(/[:,;]/g, ' ').replace(/\s+/g, ' ').trim();
  if (nom === '' && groupes.length === 0 && direct === null) return { erreur: 'Rien à lancer. Écris des dés (1d12+2d6), ou le nom d’une compétence (Voyage).' };
  if (groupes.length === 0 && nom === '' && direct !== null) return { erreur: 'Dis ce que vaut ce résultat : par exemple « d: Arcs =14 ».' };
  return { nom, groupes, bonusDes, modif, mode, direct };
}

// La compétence que désigne un nom (accents, majuscules et pluriel sans importance) ; plusieurs possibles = ambiguë.
export function trouverCompetence(nom: string): { id: string; nom: string } | 'ambigu' | null {
  const q = sansAccent(nom).replace(/\s+/g, ' ').trim();
  if (q === '') return null;
  const toutes = [...COMPETENCES, ...COMBAT].map((c) => ({ id: c.id, nom: c.nom, cle: sansAccent(c.nom) }));
  const exacte = toutes.find((c) => c.cle === q || c.cle === `${q}s` || `${c.cle}s` === q || c.id === q);
  if (exacte) return { id: exacte.id, nom: exacte.nom };
  const debut = toutes.filter((c) => c.cle.startsWith(q) || q.startsWith(c.cle.replace(/s$/, '')));
  if (debut.length === 1) return { id: debut[0].id, nom: debut[0].nom };
  return debut.length > 1 ? 'ambigu' : null;
}

// Tire les groupes de dés écrits ; chaque groupe a son mode (« fav » : chaque dé est jeté deux fois, on garde le meilleur).
function tirerGroupes(groupes: readonly GroupeDes[], defaut: ModeJet, ctx: ContexteDes): { des: DeTire[] } | { erreur: string } {
  const des: DeTire[] = [];
  for (const g of groupes) {
    const type = `d${g.faces}` as TypeChoix;
    if (!FACES_OK.includes(g.faces)) return { erreur: `Il n'existe pas de D${g.faces} ici. Dés : ${TYPES_CHOIX.map((t) => t.toUpperCase()).join(', ')}.` };
    const mode = g.mode !== 'normal' ? g.mode : defaut;
    const r = tirerAvecMode({ [type]: g.n }, ctx.reglages, mode, ctx.rng);
    if (r.reduit) return { erreur: `Trop de dés : ${MAX_DES / 2} au plus avec fav ou defav (chaque dé est jeté deux fois).` };
    des.push(...r.des);
  }
  return des.length > MAX_DES ? { erreur: `Trop de dés : ${MAX_DES} au plus (un dé favorisé ou défavorisé en compte deux).` } : { des };
}

// Prépare le jet d'une ligne : tire les dés, lit le résultat. `sansBac` : rien à rouler (résultat donné).
export function preparerJet(a: AnalyseDes, ctx: ContexteDes): JetPret | { erreur: string } {
  const comp = a.nom === '' ? null : trouverCompetence(a.nom);
  if (comp === 'ambigu') return { erreur: `« ${a.nom} » peut être plusieurs compétences : écris-en plus.` };
  // Les dés écrits ne sont forçables sur une compétence que si ce sont des D12 (destin) et des D6 (maîtrise).
  const forceCompetence = comp !== null && (a.groupes.length === 0 || a.groupes.every((g) => g.faces === 12 || g.faces === 6));
  if (comp && forceCompetence && !(a.direct !== null && !ctx.fiche)) { // résultat donné sans fiche : on écrit seulement le résultat (plus bas)
    if (!ctx.fiche) return { erreur: `${comp.nom} : choisis un personnage dans le menu « qui parle » (le MJ n'a pas de fiche).` };
    const base = parametresJet(ctx.fiche, comp.id);
    if (!base) return { erreur: `Compétence inconnue : ${a.nom}.` };
    const pos = ctx.position?.(comp.id) ?? { des: 0, notes: [] };
    const forces = a.groupes.length > 0;
    const rang = forces ? Math.min(MAITRISE_MAX * 2, a.groupes.filter((g) => g.faces === 6).reduce((n, g) => n + g.n, 0)) : base.rang;
    const p = { ...base, rang, desEnPlus: pos.des, notes: pos.notes };
    if (a.direct !== null) { // résultat donné : on lit seulement contre le SR
      const ok = a.direct + a.modif >= p.sr;
      return { des: [], lignes: [`${p.nom} · SR ${p.sr}`, `Résultat donné : ${a.direct}${a.modif !== 0 ? ` (${a.modif > 0 ? '+' : '−'}${Math.abs(a.modif)})` : ''}`], total: a.direct + a.modif, pastilles: [], verdict: { texte: ok ? 'Réussite' : 'Échec', ok } };
    }
    const auto = modeAutomatique(p.favorite, a.mode);
    const md = a.bonusDes + pos.des;
    const note = [auto.note, forces ? `Dés écrits : ${rang} dé${rang > 1 ? 's' : ''} de Maîtrise` : null, ...pos.notes].filter((n): n is string => n !== null && n !== '').join(' · ') || null;
    const des = desJetAnneau(rang + md, auto.mode, ctx.rng);
    const r = evaluerJetAnneau(des, p, auto.mode, a.modif, note, a.bonusDes + pos.des);
    return { des, lignes: r.lignes, total: r.total, pastilles: r.des, verdict: r.verdict };
  }
  // Un nom qui n'est pas sur la fiche (Intimidation…) : compétence libre, lancée à la façon de L'Anneau Unique (dé du Destin + un dé de Maîtrise par « +1D »), sans verdict.
  if (a.nom !== '' && a.groupes.length === 0 && !comp && a.direct === null) {
    const rang = Math.max(0, a.bonusDes);
    const p = { nom: a.nom, rang, favorite: false, sr: 0, epuise: ctx.fiche?.epuise === true, melancolique: false };
    const des = desJetAnneau(rang, a.mode, ctx.rng);
    const r = evaluerJetAnneau(des, p, a.mode, a.modif, 'Hors fiche : dé du Destin + dés de Maîtrise', a.bonusDes);
    return { des, lignes: [a.nom, ...r.lignes.slice(1)], total: r.total, pastilles: r.des }; // la première ligne (SR 0) est remplacée par le nom
  }
  // Jet libre : des dés (étiquetés par le nom), ou un résultat donné.
  const etiquette = a.nom !== '' ? a.nom : null;
  if (a.direct !== null) return { des: [], lignes: [etiquette ?? 'Jet', `Résultat donné : ${a.direct}${a.modif !== 0 ? ` (${a.modif > 0 ? '+' : '−'}${Math.abs(a.modif)})` : ''}`], total: a.direct + a.modif, pastilles: [] };
  if (a.groupes.length === 0) return { erreur: 'Dis quoi lancer : des dés (1d12+2d6) ou une compétence.' };
  // « +1D » sur un jet libre : un dé de plus (ou de moins) du type le plus nombreux.
  let groupes = a.groupes.map((g) => ({ ...g }));
  if (a.bonusDes !== 0) {
    const gros = groupes.reduce((m, g, i) => (g.n > groupes[m].n ? i : m), 0);
    const choix = appliquerModifDes({ [`d${groupes[gros].faces}`]: groupes[gros].n } as Partial<Record<TypeChoix, number>>, a.bonusDes);
    groupes = groupes.map((g, i) => (i === gros ? { ...g, n: choix[`d${g.faces}` as TypeChoix] ?? 0 } : g)).filter((g) => g.n > 0);
  }
  const t = tirerGroupes(groupes, a.mode, ctx);
  if ('erreur' in t) return t;
  const r = resumer(t.des, a.modif, 'normal');
  const notes = groupes.filter((g) => g.mode !== 'normal' || a.mode !== 'normal').map((g) => `${NOM_DE[`d${g.faces}` as TypeChoix]} ${(g.mode !== 'normal' ? g.mode : a.mode) === 'adv' ? 'favorisé' : 'défavorisé'}`);
  const lignes = [...(etiquette ? [etiquette] : []), ...(a.bonusDes !== 0 ? [`Dés : ${texteModifDes(a.bonusDes)}`] : []), ...notes, ...r.lignes];
  return { des: t.des, lignes, total: r.total, pastilles: pastillesDes(t.des) };
}

// Le texte d'aide du bouton « ? » : les règles de saisie du chat.
export const AIDE_CHAT: readonly { titre: string; lignes: readonly string[] }[] = [
  { titre: 'Parler', lignes: ['Tape ton texte et Entrée. Le menu à gauche dit qui parle (MJ, Méta, un personnage, un PNJ posé).', 'Les touches @ ? d: -> => aident à écrire en Lonelog ; le bouton « Lonelog » les éteint (chat libre).'] },
  { titre: 'Lancer des dés : d:', lignes: ['d: 1d12+2d6 — lance ces dés dans le bac et écrit le total. d: 2d6+3 ajoute 3 au total.', 'd: 1d12fav+2d6 — « fav » : chaque dé de ce groupe est jeté deux fois, on garde le meilleur. « defav » : le moins bon.', 'Dés possibles : d2 d4 d6 d8 d10 d12 d20 d100 (20 dés au plus).'] },
  { titre: 'Lancer une compétence', lignes: ['Choisis un personnage dans le menu « qui parle », puis : d: Voyage — lance son dé du Destin et ses dés de Maîtrise (Épuisé, Mélancolique et compétence favorite sont pris en compte).', 'Les compétences de combat aussi (d: Arcs) ; en combat, les dés de position sont ajoutés.', 'On peut écrire sans accent ni majuscule, et une partie du nom suffit (d: persu). Un nom qui n’est pas sur la fiche (Intimidation) se lance quand même : dé du Destin + un dé de Maîtrise par « +1D », sans verdict.'] },
  { titre: 'Bonus, malus, avantage', lignes: ['d: Intimidation +1D (ou +1d6, +1D6) — un dé de Maîtrise en plus ; -1D — un en moins.', 'd: Intimidation +2 — ajoute 2 au total ; -1 en retire 1.', 'd: Intimidation fav — dé du Destin favorisé ; defav — défavorisé (les deux s’annulent).'] },
  { titre: 'Forcer les dés', lignes: ['d: Discrétion 1D12+3D6 — ignore la fiche : un dé du Destin et 3 dés de Maîtrise, le verdict reste lu contre le SR.'] },
  { titre: 'Dés physiques : donner le résultat', lignes: ['d: Arcs =14 — rien n’est lancé : le total est 14 (contre le SR de la compétence si le personnage en a une).', 'd: 1d20 =17 — écrit simplement 17.'] },
  { titre: 'Garder une ligne telle quelle', lignes: ['Une ligne qui contient -> (ex. « d: Arc, 14 -> Touché ») n’est pas lancée : elle est écrite comme tu l’as tapée.'] },
];
