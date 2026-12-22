// Chat de la table : l'historique de ce qui se dit et se joue (paroles, jets de dés). Pur, sans DOM, sérialisable : séparé de l'affichage pour une future synchro multi-joueurs.

import { texteValeur, type DeTire } from './des'; // dés
import { nettoyerArchives, nettoyerCourante, sessionDepart, type SessionArchivee, type SessionEnCours } from './sessions'; // sessions

export const CHAT_MAX = 500; // plafond de messages gardés (les plus anciens tombent)
export const TEXTE_MAX = 2000; // longueur maximale d'un message
export const LARGEUR_CHAT_MIN = 280; // largeur minimale de la fenêtre (px)
export const LARGEUR_CHAT_MAX = 900; // largeur maximale de la fenêtre (px)
export const NOM_LOC_MAX = 60; // longueur maximale d'un nom de locuteur

// Qui parle : le MJ, la méta (hors personnage), ou un personnage de la table.
export type TypeLocuteur = 'mj' | 'meta' | 'perso' | 'pnj'; // pnj : un adversaire ou PNJ posé sur la table (photocopie)
export interface Locuteur {
  type: TypeLocuteur; // genre de locuteur
  persoId?: string; // pour un personnage : son identifiant dans la bibliothèque
  nom: string; // nom affiché (copié dans le message : l'historique reste lisible si le personnage disparaît)
}

// Un dé du jet, montré en pastille dans l'étiquette.
export interface PastilleDe {
  texte: string; // ce que le dé montre (« 17 », « Œil », « 6ᚱ »)
  genre?: 'destin'; // dé du Destin (L'Anneau Unique), couleur à part
  ecarte?: boolean; // dé qui ne compte pas (écarté, ou compté pour 0) : pastille atténuée
}
// Verdict d'un jet automatisé : réussite ou échec, mis en emphase.
export interface VerdictChat { texte: string; ok: boolean }

// Le contenu d'un jet de dés écrit dans l'historique.
export interface JetChat {
  lignes: string[]; // détail (une ligne par type de dé, modificateur, états…)
  total: number; // total du jet
  des?: PastilleDe[]; // une pastille par dé
  verdict?: VerdictChat; // réussite ou échec (jets de compétence)
}

// Un message de l'historique.
export interface MessageChat {
  id: string; // identifiant
  t: number; // date (ms)
  qui: Locuteur; // qui parle
  texte: string; // le texte (vide pour un jet)
  modifie?: number; // date de la dernière modification (ms), absent = jamais modifié
  jet?: JetChat; // présent pour un jet de dés
  prive?: boolean; // vu du MJ seul (jet lancé sur la table des joueurs) : jamais envoyé à la fenêtre joueur
}

// L'état du chat sauvegardé avec la table.
export interface EtatChat {
  messages: MessageChat[]; // l'historique, du plus ancien au plus récent
  ouvert: boolean; // fenêtre dépliée ?
  quiCle: string; // locuteur choisi : « mj », « meta » ou l'identifiant d'un personnage
  largeur: number; // largeur choisie de la fenêtre dépliée, en px (0 = largeur d'origine)
  lonelog: boolean; // mode Lonelog (lignes reconnues et mises en forme) ; faux = chat libre
  session: SessionEnCours; // la session en cours (ses messages sont `messages`)
  sessions: SessionArchivee[]; // les sessions closes, archivées, du plus ancien au plus récent
}

export const CLE_MJ = 'mj'; // clé du locuteur MJ
export const CLE_META = 'meta'; // clé du locuteur méta

// L'état d'un chat neuf.
export function etatChatDepart(): EtatChat {
  return { messages: [], ouvert: false, quiCle: CLE_MJ, largeur: 0, lonelog: true, session: sessionDepart(1, 0), sessions: [] }; // fenêtre repliée, le MJ parle
}

// Un personnage posé sur la table (fiche ou jeton).
export interface PersoTable { persoId: string; nom: string }

// Une entrée du menu « qui parle ».
export interface ChoixLocuteur { cle: string; etiquette: string; locuteur: Locuteur }

// Un nom de copie sans numéro en double (« Larron #2 #2 » → « Larron #2 »), y compris dans les anciens messages.
export function nomSansDoublon(nom: string): string { return nom.replace(/(#\d+)(?:\s+\1)+$/, '$1'); }

// Deux messages du même locuteur ? (même genre et même personnage, ou même nom)
export function memeLocuteur(a: Locuteur, b: Locuteur): boolean {
  return a.type === b.type && (a.persoId ?? '') === (b.persoId ?? '') && (a.persoId !== undefined || a.nom === b.nom);
}

// Les locuteurs possibles : MJ, méta, puis chaque personnage de la table (une fois chacun).
export function choixLocuteurs(persos: readonly PersoTable[], pnjs: readonly PersoTable[] = []): ChoixLocuteur[] {
  const res: ChoixLocuteur[] = [
    { cle: CLE_MJ, etiquette: 'MJ', locuteur: { type: 'mj', nom: 'MJ' } },
    { cle: CLE_META, etiquette: 'Méta', locuteur: { type: 'meta', nom: 'Méta' } },
  ];
  const vus = new Set<string>();
  for (const p of persos) {
    if (vus.has(p.persoId)) continue; // une seule entrée par personnage
    vus.add(p.persoId);
    const nom = (p.nom.trim() || 'Sans nom').slice(0, NOM_LOC_MAX); // nom sûr
    res.push({ cle: p.persoId, etiquette: nom, locuteur: { type: 'perso', persoId: p.persoId, nom } });
  }
  for (const p of pnjs) { // adversaires et PNJ posés : chaque photocopie parle pour elle-même (« Orque #2 »)
    const cle = `pnj:${p.persoId}`;
    if (vus.has(cle)) continue;
    vus.add(cle);
    const nom = (p.nom.trim() || 'Sans nom').slice(0, NOM_LOC_MAX);
    res.push({ cle, etiquette: `${nom} (PNJ)`, locuteur: { type: 'pnj', persoId: p.persoId, nom } });
  }
  return res;
}

// Le locuteur d'une clé ; une clé disparue (personnage retiré de la table) retombe sur le MJ.
export function locuteurDe(cle: string, persos: readonly PersoTable[], pnjs: readonly PersoTable[] = []): ChoixLocuteur {
  const liste = choixLocuteurs(persos, pnjs);
  return liste.find((c) => c.cle === cle) ?? liste[0];
}

// Ajoute un message en fin d'historique (le plafond fait tomber les plus anciens).
export function ajouterMessage(messages: readonly MessageChat[], m: MessageChat): MessageChat[] {
  return [...messages, m].slice(-CHAT_MAX);
}

// Crée un message de parole ; null si le texte est vide.
export function messageTexte(id: string, t: number, qui: Locuteur, texte: string): MessageChat | null {
  const propre = texte.trim().slice(0, TEXTE_MAX); // sans blancs autour, borné
  return propre === '' ? null : { id, t, qui, texte: propre };
}

// Remplace le texte d'une parole (pas d'un jet). Texte vide : le message reste tel quel (supprimer est une autre action).
export function modifierMessage(messages: readonly MessageChat[], id: string, texte: string, now: number): MessageChat[] {
  const propre = texte.trim().slice(0, TEXTE_MAX);
  if (propre === '') return [...messages];
  return messages.map((m) => (m.id === id && !m.jet && propre !== m.texte ? { ...m, texte: propre, modifie: now } : m));
}

// Retire un message de l'historique.
export function supprimerMessage(messages: readonly MessageChat[], id: string): MessageChat[] {
  return messages.filter((m) => m.id !== id);
}

// Retire plusieurs messages d'un coup (sélection multiple).
export function supprimerMessages(messages: readonly MessageChat[], ids: ReadonlySet<string>): MessageChat[] {
  return messages.filter((m) => !ids.has(m.id));
}

// Crée un message de jet de dés.
export function messageJet(id: string, t: number, qui: Locuteur, lignes: readonly string[], total: number, des?: readonly PastilleDe[], verdict?: VerdictChat): MessageChat {
  const jet: JetChat = { lignes: lignes.slice(0, 12).map((l) => l.slice(0, 200)), total };
  if (des && des.length > 0) jet.des = des.slice(0, 40).map(pastilleSure);
  if (verdict) jet.verdict = { texte: verdict.texte.slice(0, 80), ok: verdict.ok === true };
  return { id, t, qui, texte: '', jet };
}

// Une pastille sûre (texte court).
function pastilleSure(p: PastilleDe): PastilleDe {
  return { texte: String(p.texte).slice(0, 12), ...(p.genre === 'destin' ? { genre: 'destin' as const } : {}), ...(p.ecarte === true ? { ecarte: true } : {}) };
}

// Les pastilles d'une liste de dés tirés (une par dé, dans l'ordre).
export function pastillesDes(des: readonly DeTire[]): PastilleDe[] {
  return des.map((d) => ({ texte: texteValeur(d).replace(' (rune)', 'ᚱ'), ...(d.type === 'd12a' ? { genre: 'destin' as const } : {}), ...(d.ecarte ? { ecarte: true } : {}) }));
}

// Un locuteur lu du stockage (sinon la méta).
function locuteurSur(brut: unknown): Locuteur {
  if (typeof brut !== 'object' || brut === null) return { type: 'meta', nom: 'Méta' };
  const o = brut as Record<string, unknown>;
  const nom = (typeof o.nom === 'string' ? o.nom : '').slice(0, NOM_LOC_MAX);
  if (o.type === 'mj') return { type: 'mj', nom: nom || 'MJ' };
  if (o.type === 'pnj' && typeof o.persoId === 'string' && o.persoId !== '') return { type: 'pnj', persoId: o.persoId.slice(0, 80), nom: nom || 'Sans nom' };
  if (o.type === 'perso' && typeof o.persoId === 'string' && o.persoId !== '') return { type: 'perso', persoId: o.persoId.slice(0, 80), nom: nom || 'Sans nom' };
  return { type: 'meta', nom: nom || 'Méta' };
}

// Nettoie l'historique lu du stockage : jamais d'erreur, messages absurdes ignorés.
export function nettoyerMessages(brut: unknown): MessageChat[] {
  if (!Array.isArray(brut)) return [];
  const vus = new Set<string>();
  const res: MessageChat[] = [];
  for (const x of brut.slice(-CHAT_MAX)) {
    if (typeof x !== 'object' || x === null) continue;
    const o = x as Record<string, unknown>;
    if (typeof o.id !== 'string' || o.id === '' || vus.has(o.id)) continue;
    const t = typeof o.t === 'number' && Number.isFinite(o.t) ? o.t : 0;
    const qui = locuteurSur(o.qui);
    const j = o.jet;
    if (typeof j === 'object' && j !== null) { // un jet de dés
      const jj = j as Record<string, unknown>;
      const lignes = (Array.isArray(jj.lignes) ? jj.lignes : []).filter((l): l is string => typeof l === 'string').slice(0, 12).map((l) => l.slice(0, 200));
      const total = typeof jj.total === 'number' && Number.isFinite(jj.total) ? jj.total : 0;
      const jet: JetChat = { lignes, total };
      const ds = (Array.isArray(jj.des) ? jj.des : []).slice(0, 40).filter((x): x is Record<string, unknown> => typeof x === 'object' && x !== null && typeof (x as Record<string, unknown>).texte === 'string')
        .map((x) => pastilleSure({ texte: String(x.texte), genre: x.genre === 'destin' ? 'destin' : undefined, ecarte: x.ecarte === true }));
      if (ds.length > 0) jet.des = ds;
      const v = jj.verdict; if (typeof v === 'object' && v !== null && typeof (v as Record<string, unknown>).texte === 'string') jet.verdict = { texte: String((v as Record<string, unknown>).texte).slice(0, 80), ok: (v as Record<string, unknown>).ok === true };
      vus.add(o.id); res.push({ id: o.id, t, qui, texte: '', jet, ...(o.prive === true ? { prive: true } : {}) });
      continue;
    }
    const texte = typeof o.texte === 'string' ? o.texte.trim().slice(0, TEXTE_MAX) : '';
    if (texte === '') continue; // ni parole ni jet
    vus.add(o.id); res.push({ id: o.id, t, qui, texte, ...(typeof o.modifie === 'number' && Number.isFinite(o.modifie) ? { modifie: o.modifie } : {}) });
  }
  return res;
}

// Nettoie tout l'état du chat.
export function nettoyerChat(brut: unknown): EtatChat {
  const base = etatChatDepart();
  if (typeof brut !== 'object' || brut === null) return base;
  const o = brut as Record<string, unknown>;
  return {
    messages: nettoyerMessages(o.messages),
    ouvert: typeof o.ouvert === 'boolean' ? o.ouvert : base.ouvert,
    quiCle: typeof o.quiCle === 'string' && o.quiCle !== '' ? o.quiCle.slice(0, 80) : base.quiCle,
    largeur: typeof o.largeur === 'number' && Number.isFinite(o.largeur) && o.largeur > 0 ? Math.max(LARGEUR_CHAT_MIN, Math.min(LARGEUR_CHAT_MAX, Math.round(o.largeur))) : 0, // largeur choisie
    lonelog: typeof o.lonelog === 'boolean' ? o.lonelog : base.lonelog, // mode Lonelog
    session: nettoyerCourante(o.session), // session en cours
    sessions: nettoyerArchives(o.sessions), // archives
  };
}

// Heure d'un message, « 14:05 » (heure locale).
export function heureMessage(t: number): string {
  const d = new Date(t);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// Une largeur de fenêtre bornée : jamais sous le minimum, jamais plus que le maximum ni que 70 % de l'écran (sauf si l'écran est plus étroit que le minimum).
export function largeurChatBornee(largeur: number, ecran: number): number {
  const haut = Math.max(LARGEUR_CHAT_MIN, Math.min(LARGEUR_CHAT_MAX, Math.floor(ecran * 0.7)));
  const l = Number.isFinite(largeur) ? Math.round(largeur) : LARGEUR_CHAT_MIN;
  return Math.max(LARGEUR_CHAT_MIN, Math.min(haut, l));
}
