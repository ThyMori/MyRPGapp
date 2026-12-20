// Suivi Lonelog : l'état COURANT des éléments balisés (PNJ, lieux, horloges, fils, inventaire…), relu depuis l'historique. Rien n'est stocké en double : le journal reste la seule source. Pur, sans DOM.

import { analyserTexte, type Balise } from './lonelog'; // lecture des lignes

// Un élément suivi, dans son état actuel.
export interface Element {
  genre: string; // « N », « L », « Fil », « Horloge », « Inv »…
  nom: string; // nom affiché (graphie de la dernière mention)
  etiquettes: string[]; // détails (amical, blessé…) dans l'ordre d'apparition
  stats: Record<string, number>; // valeurs chiffrées (PV 8, Stress 2…)
  progression?: { actuel: number; total: number }; // horloges, pistes, événements
  valeur?: number; // compteur (descend vers 0) ou quantité d'un objet
  ferme: boolean; // fil fermé ou abandonné, objet épuisé, adversaire mort ou en fuite
  vu: number; // rang de la dernière mention (pour trier : le plus récent d'abord)
}

// L'état de tous les éléments, par clé « genre|nom en minuscules sans accents ».
export type Suivi = Map<string, Element>;

// Une clé comparable : minuscules, sans accents ni espaces en trop.
export function cleDe(texte: string): string {
  return texte.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
}

const MOTS_FERMES = ['ferme', 'abandonne', 'closed', 'abandoned', 'mort', 'morte', 'dead', 'fui', 'fled', 'epuise', 'depleted', 'detruit']; // états qui ferment un élément

// Un détail est-il un état « fermé » ?
function estFerme(detail: string): boolean { return MOTS_FERMES.includes(cleDe(detail)); }

// Met à jour la liste d'étiquettes et les stats d'un élément avec un détail : « +x », « -x », « a→b », « PV 8 », « PV-2 », « PV+3 », ou une étiquette simple.
function appliquerDetail(e: Element, detail: string): void {
  const d = detail.trim();
  if (d === '') return;
  const fleche = /^(.+?)\s*(?:→|->)\s*(.+)$/.exec(d); // « amical→hostile », « PV 8→6 »
  if (fleche) {
    const a = /^(.*?)\s*(\d+)$/.exec(fleche[1].trim()), b = /^(\d+)$/.exec(fleche[2].trim());
    if (a && a[1] !== '' && b) { e.stats[a[1]] = Number(b[1]); return; } // statistique : « PV 8→6 »
    const i = e.etiquettes.findIndex((x) => cleDe(x) === cleDe(fleche[1]));
    if (i >= 0) e.etiquettes[i] = fleche[2].trim(); else e.etiquettes.push(fleche[2].trim());
    if (estFerme(fleche[2])) e.ferme = true;
    return;
  }
  const delta = /^([^\d+\-][^+\-]*?)\s*([+-])\s*(\d+)$/.exec(d); // « PV-2 », « Stress+1 »
  if (delta) { e.stats[delta[1].trim()] = (e.stats[delta[1].trim()] ?? 0) + (delta[2] === '-' ? -1 : 1) * Number(delta[3]); return; }
  const fixe = /^([^\d+\-].*?)\s+(\d+)$/.exec(d); // « PV 8 »
  if (fixe) { e.stats[fixe[1].trim()] = Number(fixe[2]); return; }
  if (d.startsWith('+') && d.length > 1) { const x = d.slice(1).trim(); if (!e.etiquettes.some((y) => cleDe(y) === cleDe(x))) e.etiquettes.push(x); return; }
  if (d.startsWith('-') && d.length > 1) { const x = cleDe(d.slice(1)); e.etiquettes = e.etiquettes.filter((y) => cleDe(y) !== x); return; }
  if (/^(unique|quest)$/i.test(d)) return;
  if (!e.etiquettes.some((y) => cleDe(y) === cleDe(d))) e.etiquettes.push(d);
  if (estFerme(d)) e.ferme = true;
}

// Prend en compte une balise (rang = ordre de lecture).
export function appliquerBalise(suivi: Suivi, b: Balise, rang: number): void {
  let nom = b.nom, delta: number | null = null;
  const m = /^(.*?)\s*([+-])\s*(\d+)$/.exec(nom); // « Torche-1 », « Torche+2 »
  if ((b.genre === 'Inv' || b.genre === 'Wealth') && m && m[1] !== '') { nom = m[1]; delta = (m[2] === '-' ? -1 : 1) * Number(m[3]); }
  const c = /^(.*?)\s+(\d+)$/.exec(nom); // « Or 45 » (richesse), « Aube 3 » (compteur)
  let valeurNom: number | undefined;
  if (!b.progression && c && c[1] !== '' && (b.genre === 'Compteur' || b.genre === 'Wealth')) { nom = c[1]; valeurNom = Number(c[2]); }
  const cle = `${b.genre}|${cleDe(nom)}`;
  let e = suivi.get(cle);
  if (!e) { e = { genre: b.genre, nom, etiquettes: [], stats: {}, ferme: false, vu: rang }; suivi.set(cle, e); }
  e.nom = nom; e.vu = rang;
  if (b.reference) return; // [#N:Jonah] : simple renvoi, rien ne change
  if (b.progression) e.progression = b.progression;
  if (valeurNom !== undefined) e.valeur = valeurNom;
  if (delta !== null) e.valeur = Math.max(0, (e.valeur ?? 0) + delta);
  for (const champ of b.champs) {
    const q = /^(\d+)(?:\s*(?:→|->)\s*(\d+))?$/.exec(champ.trim()); // quantité : « 3 » ou « 3→2 »
    if (q && (b.genre === 'Inv' || b.genre === 'Wealth')) { e.valeur = Number(q[2] ?? q[1]); continue; }
    if (/^(depleted|epuise|épuisé)$/i.test(champ.trim()) && b.genre === 'Inv') { e.valeur = 0; e.ferme = true; continue; }
    appliquerDetail(e, champ);
  }
  if (b.genre === 'Inv' && e.valeur !== undefined) e.ferme = e.valeur <= 0 || e.etiquettes.some(estFerme);
  if ((b.genre === 'Fil' || b.genre === 'F') && !b.champs.some(estFerme) && b.champs.length > 0 && b.champs.some((x) => /^(ouvert|open)$/i.test(x.trim()))) e.ferme = false; // fil rouvert
  if (b.progression && (b.genre === 'Horloge' || b.genre === 'Piste')) e.ferme = false;
}

// Calcule le suivi d'une suite de textes de messages, du plus ancien au plus récent.
export function calculerSuivi(textes: readonly string[]): Suivi {
  const suivi: Suivi = new Map();
  let rang = 0;
  for (const t of textes) for (const l of analyserTexte(t)) for (const s of l.segments) if ('balise' in s) appliquerBalise(suivi, s.balise, rang++);
  return suivi;
}

// Les éléments d'un genre : ouverts d'abord, du plus récent au plus ancien.
export function elementsDe(suivi: Suivi, ...genres: string[]): Element[] {
  return [...suivi.values()].filter((e) => genres.includes(e.genre)).sort((a, b) => Number(a.ferme) - Number(b.ferme) || b.vu - a.vu);
}

// L'élément sous forme de balise (pour le dessiner comme dans le chat).
export function versBalise(e: Element): Balise {
  const champs = [...e.etiquettes, ...Object.entries(e.stats).map(([k, v]) => `${k} ${v}`)];
  if (e.valeur !== undefined) champs.unshift(String(e.valeur));
  const brut = `[${e.genre}:${e.nom}${champs.length > 0 ? `|${champs.join('|')}` : ''}]`;
  return { genre: e.genre, nom: e.nom, champs, reference: false, ...(e.progression ? { progression: e.progression } : {}), brut };
}

// Une proposition de complétion : ce qui est inséré, ce qui est affiché, et l'aide (infobulle).
export interface Proposition { texte: string; libelle: string; aide?: string }
// Complétion : le mot remplacé commence au rang `debut` ; `indice` est une phrase d'aide affichée avec les boutons.
export interface Completion { debut: number; propositions: Proposition[]; indice?: string }

// Les genres de balise : texte inséré, nom clair, aide (infobulle) et exemple.
export const AIDE_GENRES: readonly { genre: string; libelle: string; aide: string; indice: string }[] = [
  { genre: 'N:', libelle: 'PNJ', aide: 'Personnage non joueur. Exemple : [N:Jonah|amical|blessé]. Plus tard : [#N:Jonah] pour le rappeler, [N:Jonah|+armé|-blessé] pour le changer.', indice: 'PNJ : nom, puis |détails (amical, blessé…)' },
  { genre: 'L:', libelle: 'Lieu', aide: 'Un lieu qui compte. Exemple : [L:Phare|en ruine|orageux].', indice: 'Lieu : nom, puis |ambiance (sombre, calme…)' },
  { genre: 'E:', libelle: 'Événement', aide: 'Un événement ou une horloge de l\'intrigue, progression actuelle/total. Exemple : [E:ComplotCultiste 2/6].', indice: 'Événement : nom et progression, ex. Complot 2/6' },
  { genre: 'Fil:', libelle: 'Fil conducteur', aide: 'Une question ou un objectif de l\'histoire, Ouvert, Fermé ou Abandonné. Exemple : [Fil:Retrouver la sœur|Ouvert].', indice: 'Fil : nom, puis |Ouvert ou |Fermé' },
  { genre: 'PJ:', libelle: 'Personnage joueur', aide: 'Ton personnage et ses valeurs. Exemple : [PJ:Alex|PV 8|Stress 0]. Puis [PJ:Alex|PV-2] pour perdre 2 PV.', indice: 'PJ : nom, puis |valeurs (PV 8, Stress 0…)' },
  { genre: 'F:', libelle: 'Adversaire', aide: 'Un combattant (add-on combat). Exemple : [F:Orque|Endurance 7|Haine 2|Close].', indice: 'Adversaire : nom, puis |Endurance, position, état' },
  { genre: 'Inv:', libelle: 'Objet', aide: 'Un objet et sa quantité (add-on ressources). Exemple : [Inv:Torche|3]. Puis [Inv:Torche-1] quand on en use une.', indice: 'Objet : nom, puis |quantité |détails' },
  { genre: 'Wealth:', libelle: 'Richesse', aide: 'Argent ou monnaie. Exemple : [Wealth:Or 45].', indice: 'Richesse : monnaie et montant, ex. Or 45' },
  { genre: 'Horloge:', libelle: 'Horloge', aide: 'Une menace qui se remplit. Exemple : [Horloge:Alerte 2/6]. Pleine, il se passe quelque chose.', indice: 'Horloge : nom et progression, ex. Alerte 2/6' },
  { genre: 'Piste:', libelle: 'Piste', aide: 'Un progrès vers un but. Exemple : [Piste:Évasion 3/8]. Pleine, tu réussis.', indice: 'Piste : nom et progression, ex. Évasion 3/8' },
  { genre: 'Compteur:', libelle: 'Compteur', aide: 'Un compte à rebours. Exemple : [Compteur:Aube 3]. À zéro, le temps est écoulé.', indice: 'Compteur : nom et valeur, ex. Aube 3' },
];
const ETATS_FIL = ['Ouvert', 'Fermé', 'Abandonné']; // états proposés pour un fil

// Complétion d'une action : après @, les noms des acteurs présents. Le texte inséré remplace ce qui suit @ : « (Nom) ».
export function completerActeur(texte: string, curseur: number, noms: readonly string[]): Completion | null {
  const debutLigne = texte.lastIndexOf('\n', curseur - 1) + 1;
  const avant = texte.slice(debutLigne, curseur);
  const m = /^(\s*)@\s*\(?([^)]*)$/.exec(avant);
  if (!m) return null;
  const saisi = cleDe(m[2]);
  const vus = new Set<string>();
  const prop: Proposition[] = [];
  for (const n of noms) {
    const c = cleDe(n);
    if (c === '' || vus.has(c) || (saisi !== '' && !c.startsWith(saisi)) || c === saisi) continue;
    vus.add(c); prop.push({ texte: `(${n}) `, libelle: n, aide: `Action de ${n} : @(${n}) …` });
  }
  if (prop.length === 0) return null;
  return { debut: debutLigne + m[1].length + 1, propositions: prop.slice(0, 10), indice: '@ seul = ton personnage ; @(Nom) = un autre acteur' };
}

// Complétion dans une balise : genres après « [ », noms connus après « [N: », détails connus après « | ».
export function completer(texte: string, curseur: number, suivi: Suivi, acteurs: readonly string[] = []): Completion | null {
  const avant = texte.slice(0, curseur);
  const ouvert = avant.lastIndexOf('['), ferme = avant.lastIndexOf(']');
  if (ouvert < 0 || ferme > ouvert) return completerActeur(texte, curseur, acteurs); // hors crochet : une action peut suggérer des acteurs
  const dedans = avant.slice(ouvert + 1);
  const m = /^(#?)([A-Za-zÀ-ÿ]{0,12})(:?)([^|]*)((?:\|[^|]*)*)$/.exec(dedans);
  if (!m) return null;
  const genreTape = m[2];
  if (m[3] === '') { // on tape encore le genre
    const p = AIDE_GENRES.filter((g) => cleDe(g.genre).startsWith(cleDe(genreTape)) && cleDe(g.genre) !== cleDe(genreTape));
    return p.length > 0 ? { debut: ouvert + 1 + m[1].length, propositions: p.map((g) => ({ texte: g.genre, libelle: `${g.genre} ${g.libelle}`, aide: g.aide })), indice: 'Choisis le type de balise (survol : exemple)' } : null;
  }
  const genre = genreTape === 'PC' ? 'PJ' : genreTape;
  const info = AIDE_GENRES.find((g) => cleDe(g.genre) === cleDe(`${genre}:`));
  if (m[5] !== '') { // dans les détails, après un |
    const jeton = m[5].slice(m[5].lastIndexOf('|') + 1);
    const deja = new Set(m[5].split('|').map((x) => cleDe(x)));
    const saisi = cleDe(jeton.replace(/^[+\-]/, ''));
    const signe = /^[+\-]/.exec(jeton)?.[0] ?? '';
    const candidats = genre === 'Fil' ? ETATS_FIL : [...new Set(elementsDe(suivi, genre).flatMap((e) => e.etiquettes))];
    const prop = candidats.filter((c) => !deja.has(cleDe(c)) && cleDe(c).startsWith(saisi) && cleDe(c) !== saisi).slice(0, 8).map((c) => ({ texte: signe + c, libelle: signe + c, aide: `Détail déjà utilisé : ${c}` }));
    return prop.length > 0 ? { debut: curseur - jeton.length, propositions: prop, ...(info ? { indice: info.indice } : {}) } : null;
  }
  const saisi = cleDe(m[4]);
  const prop = elementsDe(suivi, genre).filter((e) => cleDe(e.nom).startsWith(saisi) && cleDe(e.nom) !== saisi).map((e) => ({ texte: e.nom, libelle: e.nom, aide: `${info?.libelle ?? genre} déjà vu : ${e.nom}` }));
  if (prop.length > 0) return { debut: curseur - m[4].length, propositions: prop.slice(0, 8), ...(info ? { indice: info.indice } : {}) };
  return info && saisi === '' ? { debut: curseur, propositions: [], indice: info.indice } : null; // rien de connu : au moins l'aide
}
