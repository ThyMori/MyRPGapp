// Sessions du chat : la session en cours, et les sessions closes (archives). Pur, sans DOM, sérialisable.
// Clôturer une session l'archive et en ouvre une nouvelle ; « vider » efface la session en cours sans l'archiver.

import { CHAT_MAX, nettoyerMessages, type MessageChat } from './chat'; // messages du chat

export const SESSIONS_MAX = 100; // plafond de sessions archivées (les plus anciennes tombent)
export const TITRE_SESSION_MAX = 80; // longueur maximale d'un titre de session

// La session en cours.
export interface SessionEnCours { numero: number; titre: string; debut: number }

// Une session archivée.
export interface SessionArchivee { id: string; numero: number; titre: string; debut: number; fin: number; messages: MessageChat[] }

// Le titre d'une session qui n'en a pas reçu un.
export function titreParDefaut(numero: number): string { return `Session ${numero}`; }

// Une session en cours neuve.
export function sessionDepart(numero: number, now: number): SessionEnCours { return { numero, titre: titreParDefaut(numero), debut: now }; }

// Un titre propre : sans blancs autour, borné ; vide : le titre par défaut.
export function titreSur(titre: string, numero: number): string {
  const t = titre.trim().slice(0, TITRE_SESSION_MAX);
  return t === '' ? titreParDefaut(numero) : t;
}

// Clôture la session en cours : elle est archivée (avec ses messages) et une nouvelle commence, messages vides.
// Une session sans message n'est pas archivée (rien à garder) mais le numéro ne change pas non plus.
export function cloturer(courante: SessionEnCours, messages: readonly MessageChat[], archives: readonly SessionArchivee[], id: string, now: number): { courante: SessionEnCours; messages: MessageChat[]; archives: SessionArchivee[] } {
  if (messages.length === 0) return { courante, messages: [], archives: [...archives] }; // rien à archiver
  const archive: SessionArchivee = { id, numero: courante.numero, titre: courante.titre, debut: courante.debut, fin: now, messages: messages.slice(-CHAT_MAX) };
  return { courante: sessionDepart(courante.numero + 1, now), messages: [], archives: [...archives, archive].slice(-SESSIONS_MAX) };
}

// Renomme la session en cours.
export function renommerCourante(courante: SessionEnCours, titre: string): SessionEnCours { return { ...courante, titre: titreSur(titre, courante.numero) }; }

// Renomme une session archivée.
export function renommerArchive(archives: readonly SessionArchivee[], id: string, titre: string): SessionArchivee[] {
  return archives.map((s) => (s.id === id ? { ...s, titre: titreSur(titre, s.numero) } : s));
}

// Supprime une session archivée.
export function supprimerArchive(archives: readonly SessionArchivee[], id: string): SessionArchivee[] { return archives.filter((s) => s.id !== id); }

// La plus récente d'abord (pour le menu).
export function recentesD(archives: readonly SessionArchivee[]): SessionArchivee[] { return [...archives].sort((a, b) => b.fin - a.fin); }

// Nettoie la session en cours lue du stockage.
export function nettoyerCourante(brut: unknown, now = 0): SessionEnCours {
  const o = typeof brut === 'object' && brut !== null ? (brut as Record<string, unknown>) : {};
  const numero = typeof o.numero === 'number' && Number.isInteger(o.numero) && o.numero >= 1 && o.numero < 1e6 ? o.numero : 1;
  return { numero, titre: titreSur(typeof o.titre === 'string' ? o.titre : '', numero), debut: typeof o.debut === 'number' && Number.isFinite(o.debut) ? o.debut : now };
}

// Nettoie les archives lues du stockage : jamais d'erreur, entrées absurdes ignorées.
export function nettoyerArchives(brut: unknown): SessionArchivee[] {
  if (!Array.isArray(brut)) return [];
  const vus = new Set<string>();
  const res: SessionArchivee[] = [];
  for (const x of brut.slice(-SESSIONS_MAX)) {
    if (typeof x !== 'object' || x === null) continue;
    const o = x as Record<string, unknown>;
    if (typeof o.id !== 'string' || o.id === '' || vus.has(o.id)) continue;
    const numero = typeof o.numero === 'number' && Number.isInteger(o.numero) && o.numero >= 1 ? o.numero : 1;
    const messages = nettoyerMessages(o.messages);
    vus.add(o.id);
    res.push({ id: o.id.slice(0, 80), numero, titre: titreSur(typeof o.titre === 'string' ? o.titre : '', numero), debut: typeof o.debut === 'number' && Number.isFinite(o.debut) ? o.debut : 0, fin: typeof o.fin === 'number' && Number.isFinite(o.fin) ? o.fin : 0, messages });
  }
  return res;
}

// Ajoute des sessions importées aux archives (après les existantes, plafond respecté).
export function importerSessions(archives: readonly SessionArchivee[], importees: readonly { titre: string; debut: number; fin: number; messages: MessageChat[] }[], nouvelId: () => string): SessionArchivee[] {
  const base = archives.reduce((n, s) => Math.max(n, s.numero), 0);
  const ajoutees = importees.map((s, i): SessionArchivee => ({ id: nouvelId(), numero: base + i + 1, titre: titreSur(s.titre, base + i + 1), debut: s.debut, fin: s.fin, messages: s.messages.slice(-CHAT_MAX) }));
  return [...archives, ...ajoutees].slice(-SESSIONS_MAX);
}
