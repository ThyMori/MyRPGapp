// Oracles : l'oracle Oui/Non du mode Arpenteur, quelques oracles génériques, et les oracles créés par la personne (listes à tirer). Rangés par univers puis par thème. Pur, sans DOM.
// Les oracles intégrés sont écrits ici (aucun texte de livre) ; les oracles personnels sont à la personne, exportables et importables en fichier JSON.

import { entier } from './des'; // tirage d'un entier

export const ENTREES_MAX = 100; // nombre maximal d'entrées d'une table (un dé jusqu'à d100)
export const ENTREE_LONGUEUR_MAX = 200; // longueur maximale d'une entrée
export const ORACLES_MAX = 300; // nombre maximal d'oracles personnels
export const IMPORT_ORACLES_MAX = 1_000_000; // taille maximale d'un fichier d'oracles importé (caractères)
export const FORMAT_ORACLES = 'myrpgapp-oracles'; // marque des fichiers d'oracles

// Genre d'oracle : le Oui/Non d'Arpenteur (dé du Destin) ou une table à tirer.
export type TypeOracle = 'ouinon-arpenteur' | 'table';
// Ce qui s'écrit : une réponse à une question (« ? … -> … ») ou un tirage dans une table (« tbl: … »).
export type FormeOracle = 'question' | 'tirage';

export interface Oracle {
  id: string; // identifiant
  nom: string; // nom affiché
  univers: string; // l'univers : « L'Anneau Unique (mode Arpenteur) », « Générique »…
  theme: string; // le thème dans l'univers : « Questions oui/non »…
  description: string; // à quoi il sert
  type: TypeOracle; // genre
  forme: FormeOracle; // ce qui s'écrit dans le chat
  entrees: string[]; // les entrées d'une table (vide pour le Oui/Non d'Arpenteur)
  integre: boolean; // fourni avec l'application (ni modifiable ni supprimable)
}

export const UNIVERS_ARPENTEUR = "L'Anneau Unique (mode Arpenteur)";
export const UNIVERS_GENERIQUE = 'Générique';
export const ID_OUI_NON_ARPENTEUR = 'integre:arpenteur-oui-non';

// Les oracles fournis avec l'application.
export const ORACLES_INTEGRES: readonly Oracle[] = [
  { id: ID_OUI_NON_ARPENTEUR, nom: 'Oui / Non (table d\'Assertion)', univers: UNIVERS_ARPENTEUR, theme: 'Questions oui/non', description: 'Pose une question dont « oui » est l\'issue favorable, fixe une probabilité, lance un dé du Destin. La rune de Gandalf dit oui et l\'Œil dit non, avec une conséquence extrême.', type: 'ouinon-arpenteur', forme: 'question', entrees: [], integre: true },
  { id: 'integre:generique-oui-non-d6', nom: 'Oui / Non, mais / et (d6)', univers: UNIVERS_GENERIQUE, theme: 'Questions oui/non', description: 'Un d6 : de « Non, et… » à « Oui, et… ». À toi d\'interpréter le « et » et le « mais ».', type: 'table', forme: 'question', entrees: ['Non, et...', 'Non', 'Non, mais...', 'Oui, mais...', 'Oui', 'Oui, et...'], integre: true },
  { id: 'integre:generique-oui-non-d2', nom: 'Pile ou face (d2)', univers: UNIVERS_GENERIQUE, theme: 'Questions oui/non', description: 'La réponse la plus simple : oui ou non.', type: 'table', forme: 'question', entrees: ['Non', 'Oui'], integre: true },
  { id: 'integre:generique-intensite-d6', nom: 'Intensité (d6)', univers: UNIVERS_GENERIQUE, theme: 'Ambiance et intensité', description: 'À quel point ? Pour mesurer une foule, un bruit, un danger.', type: 'table', forme: 'tirage', entrees: ['Presque rien', 'Faible', 'Modéré', 'Net', 'Fort', 'Extrême'], integre: true },
];

// Un texte sûr : sans retour à la ligne, borné.
function txt(v: unknown, max: number): string {
  return (typeof v === 'string' ? v : '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

// Un oracle personnel vierge.
export function oracleVierge(id: string): Oracle {
  return { id, nom: '', univers: UNIVERS_GENERIQUE, theme: 'Divers', description: '', type: 'table', forme: 'question', entrees: [], integre: false };
}

// Nettoie un oracle personnel lu du stockage ou d'un fichier : jamais d'erreur ; null si inutilisable (pas de nom, moins de 2 entrées).
export function nettoyerOracle(brut: unknown, id: string): Oracle | null {
  if (typeof brut !== 'object' || brut === null) return null;
  const o = brut as Record<string, unknown>;
  const nom = txt(o.nom, 80);
  const entrees = (Array.isArray(o.entrees) ? o.entrees : []).map((e) => txt(e, ENTREE_LONGUEUR_MAX)).filter((e) => e !== '').slice(0, ENTREES_MAX);
  if (nom === '' || entrees.length < 2) return null;
  return { id, nom, univers: txt(o.univers, 60) || UNIVERS_GENERIQUE, theme: txt(o.theme, 60) || 'Divers', description: txt(o.description, 300), type: 'table', forme: o.forme === 'tirage' ? 'tirage' : 'question', entrees, integre: false };
}

// Nettoie la liste d'oracles personnels lue du stockage (les identifiants existants sont gardés, uniques).
export function nettoyerOracles(brut: unknown): Oracle[] {
  if (!Array.isArray(brut)) return [];
  const vus = new Set<string>(ORACLES_INTEGRES.map((x) => x.id));
  const res: Oracle[] = [];
  for (const x of brut.slice(0, ORACLES_MAX)) {
    const id = typeof x === 'object' && x !== null && typeof (x as Record<string, unknown>).id === 'string' ? txt((x as Record<string, unknown>).id, 80) : '';
    if (id === '' || vus.has(id)) continue;
    const o = nettoyerOracle(x, id);
    if (o) { vus.add(id); res.push(o); }
  }
  return res;
}

// Tous les oracles : les intégrés, puis les personnels.
export const tousLesOracles = (perso: readonly Oracle[]): Oracle[] => [...ORACLES_INTEGRES, ...perso];

// L'oracle d'un identifiant.
export const oracleDe = (perso: readonly Oracle[], id: string): Oracle | undefined => tousLesOracles(perso).find((o) => o.id === id);

// Ajoute ou remplace un oracle personnel (plafond respecté).
export function enregistrerOracle(perso: readonly Oracle[], o: Oracle): Oracle[] {
  if (o.integre) return [...perso];
  const i = perso.findIndex((x) => x.id === o.id);
  if (i >= 0) return perso.map((x) => (x.id === o.id ? o : x));
  return perso.length >= ORACLES_MAX ? [...perso] : [...perso, o];
}

// Retire un oracle personnel.
export const supprimerOracle = (perso: readonly Oracle[], id: string): Oracle[] => perso.filter((o) => o.id !== id);

// Une copie personnelle d'un oracle (un oracle intégré se personnalise ainsi) ; null si c'est le Oui/Non d'Arpenteur (pas une table).
export function copierOracle(o: Oracle, id: string): Oracle | null {
  if (o.type !== 'table') return null;
  return { ...o, id, nom: `${o.nom} (copie)`.slice(0, 80), integre: false, entrees: [...o.entrees] };
}

// Les univers, puis les thèmes de chaque univers, puis les oracles : tout rangé par ordre alphabétique (français).
export interface ArbreOracles { univers: string; themes: { theme: string; oracles: Oracle[] }[] }
export function arbreOracles(liste: readonly Oracle[]): ArbreOracles[] {
  const cmp = (a: string, b: string): number => a.localeCompare(b, 'fr', { sensitivity: 'base' });
  const res: ArbreOracles[] = [];
  for (const o of liste) {
    let u = res.find((x) => x.univers === o.univers); if (!u) { u = { univers: o.univers, themes: [] }; res.push(u); }
    let t = u.themes.find((x) => x.theme === o.theme); if (!t) { t = { theme: o.theme, oracles: [] }; u.themes.push(t); }
    t.oracles.push(o);
  }
  res.sort((a, b) => cmp(a.univers, b.univers));
  for (const u of res) { u.themes.sort((a, b) => cmp(a.theme, b.theme)); for (const t of u.themes) t.oracles.sort((a, b) => cmp(a.nom, b.nom)); }
  return res;
}

// Les univers et thèmes déjà utilisés (pour les suggestions de l'éditeur).
export function universEtThemes(liste: readonly Oracle[]): { univers: string[]; themes: string[] } {
  return { univers: [...new Set(liste.map((o) => o.univers))], themes: [...new Set(liste.map((o) => o.theme))] };
}

// Tire une entrée d'une table : son rang (1 à n) et son texte.
export function tirerEntree(o: Oracle, rng: () => number): { rang: number; n: number; entree: string } | null {
  const n = o.entrees.length;
  if (o.type !== 'table' || n < 2) return null;
  const rang = entier(n, rng) + 1;
  return { rang, n, entree: o.entrees[rang - 1] };
}

// Les lignes Lonelog d'un tirage : « ? question » (si elle est posée), puis « -> réponse (d6=4) » ou « tbl: Nom d6=4 -> réponse ».
export function lignesTirage(o: Oracle, question: string, rang: number): string[] {
  const n = o.entrees.length;
  const entree = o.entrees[rang - 1] ?? '';
  const q = question.replace(/\s+/g, ' ').replace(/^\?\s*/, '').trim();
  const lignes: string[] = [];
  if (q !== '') lignes.push(`? ${q.endsWith('?') ? q : `${q} ?`}`);
  lignes.push(o.forme === 'question' ? `-> ${entree} (d${n}=${rang})` : `tbl: ${o.nom} d${n}=${rang} -> ${entree}`);
  return lignes;
}

// Le fichier d'export des oracles personnels (JSON lisible).
export function exporterOracles(liste: readonly Oracle[]): string {
  const propres = liste.filter((o) => !o.integre && o.type === 'table').map((o) => ({ nom: o.nom, univers: o.univers, theme: o.theme, description: o.description, forme: o.forme, entrees: o.entrees }));
  return `${JSON.stringify({ format: FORMAT_ORACLES, version: 1, oracles: propres }, null, 2)}\n`;
}

// Lit un fichier d'oracles. null si ce n'en est pas un (ou trop gros) ; sinon les oracles valides (avec de NOUVEAUX identifiants) et le nombre d'entrées ignorées.
export function importerOracles(texte: string, nouvelId: () => string): { oracles: Oracle[]; ignores: number } | null {
  if (texte.length > IMPORT_ORACLES_MAX) return null;
  let brut: unknown;
  try { brut = JSON.parse(texte); } catch { return null; }
  if (typeof brut !== 'object' || brut === null) return null;
  const o = brut as Record<string, unknown>;
  if (o.format !== FORMAT_ORACLES || !Array.isArray(o.oracles)) return null;
  const oracles: Oracle[] = []; let ignores = 0;
  for (const x of o.oracles.slice(0, ORACLES_MAX)) { const n = nettoyerOracle(x, nouvelId()); if (n) oracles.push(n); else ignores++; }
  return { oracles, ignores };
}

// Ajoute des oracles importés aux oracles personnels (plafond respecté).
export function ajouterOracles(perso: readonly Oracle[], importes: readonly Oracle[]): Oracle[] {
  return [...perso, ...importes].slice(0, ORACLES_MAX);
}
