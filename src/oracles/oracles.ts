// Les oracles : catalogue (oracles de départ et oracles de l'utilisateur), résolution Oui/Non, tirage dans une table, recherche.
import { ADJECTIFS, NOMS, VERBES } from './tables'; // tables de départ

// Un oracle est soit un Oui/Non (d100 contre une probabilité), soit une table dont chaque entrée a un numéro.
export type OracleType = 'oui-non' | 'table';

export interface Oracle {
  id: string; // identifiant
  theme: string; // thème de classement
  nom: string; // nom
  description: string; // à quoi il sert
  type: OracleType; // genre
  entrees: string[]; // entrées d'une table (vide pour un Oui/Non)
  perso: boolean; // créé par l'utilisateur
}

// Nombre d'entrées d'une table de départ (un d100).
export const TAILLE_D100 = 100;

// Les oracles de départ.
export const OUI_NON: Oracle = { id: 'oui-non', theme: 'Questions', nom: 'Oui / Non', type: 'oui-non', entrees: [], perso: false, description: "Pose une question fermée, choisis sa probabilité, lance le d100 : sous le seuil, c'est Oui. Un jet très bas ajoute « et… » (en plus), un jet très haut « Non, et… », et près du seuil c'est « mais… » (avec un bémol)." };
export const ACTION: Oracle = { id: 'action', theme: 'Inspiration', nom: 'Action (verbe)', type: 'table', entrees: VERBES, perso: false, description: "d100 : un verbe, ce que quelqu'un fait ou tente. À lire avec un thème." };
export const THEME: Oracle = { id: 'theme', theme: 'Inspiration', nom: 'Thème (nom)', type: 'table', entrees: NOMS, perso: false, description: 'd100 : un nom, de quoi il est question. À lire avec une action ou une définition.' };
export const DEFINITION: Oracle = { id: 'definition', theme: 'Inspiration', nom: 'Définition (adjectif)', type: 'table', entrees: ADJECTIFS, perso: false, description: 'd100 : un adjectif, comment est la chose ou la personne. À lire avec un thème.' };
export const DE_DEPART: Oracle[] = [OUI_NON, ACTION, THEME, DEFINITION];

// Les cinq probabilités proposées pour un Oui/Non (seuil = chance sur 100 que la réponse soit Oui).
export const PROBABILITES = [
  { id: 'tres-improbable', libelle: 'Très improbable', seuil: 10 },
  { id: 'improbable', libelle: 'Improbable', seuil: 25 },
  { id: 'incertain', libelle: 'Une chance sur deux', seuil: 50 },
  { id: 'probable', libelle: 'Probable', seuil: 75 },
  { id: 'tres-probable', libelle: 'Très probable', seuil: 90 },
] as const;

// Résultat d'un Oui/Non.
export interface ReponseOuiNon {
  oui: boolean; // la réponse
  nuance: '' | 'et…' | 'mais…'; // « et… » : en plus, plus fort ; « mais… » : avec un bémol
  texte: string; // « Oui, mais… »
}

// Résout un Oui/Non : `de` (1 à 100) contre `seuil` (1 à 99).
export function resoudreOuiNon(de: number, seuil: number): ReponseOuiNon {
  const oui = de <= seuil; // sous le seuil : Oui
  const extreme = oui ? de <= Math.ceil(seuil / 5) : de > 100 - Math.ceil((100 - seuil) / 5); // un cinquième de la zone, vers le bord
  const proche = oui ? de > seuil - 5 : de <= seuil + 5; // à moins de 5 points du seuil
  const nuance = extreme ? 'et…' : proche ? 'mais…' : ''; // « et… » l'emporte sur « mais… »
  return { oui, nuance, texte: `${oui ? 'Oui' : 'Non'}${nuance ? `, ${nuance}` : ''}` }; // texte lisible
}

// Taille du dé d'un oracle (100 pour un Oui/Non, le nombre d'entrées pour une table).
export function tailleDe(o: Oracle): number {
  return o.type === 'oui-non' ? TAILLE_D100 : Math.max(1, o.entrees.length); // dé de l'oracle
}

// L'entrée d'une table pour un dé donné (1 à la taille de la table ; hors limites : null).
export function entreeDe(o: Oracle, de: number): string | null {
  if (o.type !== 'table' || !Number.isInteger(de) || de < 1 || de > o.entrees.length) return null; // dé invalide
  return o.entrees[de - 1]; // entrée numérotée à partir de 1
}

// Lit un dé tapé à la main (dé réel) : 1 à `max` ; « 0 » ou « 00 » vaut 100 pour un d100.
export function lireDe(brut: string, max: number): number | null {
  const t = brut.trim(); // texte tapé
  if (!/^\d{1,3}$/.test(t)) return null; // pas un nombre entier
  const n = Number(t); // valeur
  if (max === TAILLE_D100 && n === 0) return TAILLE_D100; // 00 = 100
  return n >= 1 && n <= max ? n : null; // dans la plage
}

// Enlève accents et majuscules (pour chercher sans se soucier de l'écriture).
export function normaliser(t: string): string {
  return t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); // sans accents, en minuscules
}

// Les oracles qui correspondent à la recherche : chaque mot tapé doit se trouver dans le thème, le nom, la description ou une entrée.
export function chercher(liste: Oracle[], requete: string): Oracle[] {
  const mots = normaliser(requete).split(/\s+/).filter(Boolean); // mots cherchés
  if (!mots.length) return liste; // pas de recherche : tout
  return liste.filter((o) => {
    const foin = normaliser(`${o.theme} ${o.nom} ${o.description} ${o.entrees.join(' ')}`); // tout le texte de l'oracle
    return mots.every((m) => foin.includes(m)); // tous les mots y sont
  });
}

// Classe les oracles par thème : Questions puis Inspiration, puis les thèmes de l'utilisateur par ordre alphabétique.
export function parThemes(liste: Oracle[]): { theme: string; oracles: Oracle[] }[] {
  const ordre = ['Questions', 'Inspiration']; // thèmes de départ, en premier
  const themes = [...new Set(liste.map((o) => o.theme))].sort((a, b) => {
    const ia = ordre.indexOf(a); // rang de a
    const ib = ordre.indexOf(b); // rang de b
    if (ia >= 0 || ib >= 0) return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib); // thèmes de départ d'abord
    return a.localeCompare(b, 'fr'); // puis alphabétique
  });
  return themes.map((theme) => ({ theme, oracles: liste.filter((o) => o.theme === theme) })); // groupes
}

// Lit les entrées tapées (une par ligne, numéro de début facultatif) : au plus 100, sans ligne vide.
export function lireEntrees(texte: string): string[] {
  return texte.split('\n').map((l) => l.trim().replace(/^(?:\d{1,3}\s*[.:)-]\s+|-\s+)/, '').trim()).filter(Boolean).map((l) => l.slice(0, 120)).slice(0, TAILLE_D100); // lignes nettoyées
}

// Remet en ordre les oracles de l'utilisateur lus dans le stockage.
export function sanitizeOraclesPerso(raw: unknown): Oracle[] {
  if (!Array.isArray(raw)) return []; // pas une liste
  const sortie: Oracle[] = []; // oracles valides
  const vus = new Set<string>(); // identifiants pris
  for (const r of raw.slice(0, 200)) {
    if (typeof r !== 'object' || r === null) continue; // pas un objet
    const o = r as Record<string, unknown>; // objet lu
    const entrees = (Array.isArray(o.entrees) ? o.entrees : []).filter((e): e is string => typeof e === 'string' && e.trim() !== '').map((e) => e.slice(0, 120)).slice(0, TAILLE_D100); // entrées valides
    const nom = typeof o.nom === 'string' ? o.nom.trim().slice(0, 60) : ''; // nom
    if (entrees.length < 2 || !nom) continue; // une table a un nom et au moins deux entrées
    let id = typeof o.id === 'string' && o.id ? o.id.slice(0, 60) : ''; // identifiant
    if (!id || vus.has(id) || DE_DEPART.some((d) => d.id === id)) id = `perso-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`; // identifiant neuf si absent ou déjà pris
    vus.add(id); // pris
    sortie.push({ id, theme: (typeof o.theme === 'string' && o.theme.trim() ? o.theme.trim() : 'Mes oracles').slice(0, 40), nom, description: typeof o.description === 'string' ? o.description.slice(0, 200) : '', type: 'table', entrees, perso: true });
  }
  return sortie;
}
