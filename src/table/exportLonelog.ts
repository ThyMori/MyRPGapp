// Export et import des sessions du chat au format Lonelog : Markdown numérique (notation dans des blocs de code, sessions en titres) ou carnet analogique (en-têtes écrits, sans clôtures). Pur, sans DOM.

import { messageTexte, type Locuteur, type MessageChat } from './chat'; // messages
import { analyserLigne, ligneDuJet } from './lonelog'; // lignes
import { titreSur } from './sessions'; // titres

export const IMPORT_MAX_CARACTERES = 2_000_000; // taille maximale d'un fichier importé
export type FormatExport = 'markdown' | 'carnet';

// Une session à exporter ou importée.
export interface SessionTexte { titre: string; debut: number; fin: number; messages: MessageChat[] }

// « 2026-12-20 » d'une date (vide si absurde).
function dateIso(t: number): string {
  const d = new Date(t);
  if (t === 0 || Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Les lignes Lonelog d'un message : un jet devient « d: … -> … » ; une parole d'un personnage devient un dialogue ; une parole méta devient une note.
export function lignesDuMessage(m: MessageChat): string[] {
  if (m.jet) return [ligneDuJet(m.jet)];
  const lignes = m.texte.split('\n').map((l) => l.trim()).filter((l) => l !== '');
  return lignes.map((l) => {
    if (/^["«“]/.test(l)) { if (m.qui.type === 'perso') return `PJ (${m.qui.nom}) : ${l}`; if (m.qui.type === 'pnj') return `N (${m.qui.nom}) : ${l}`; return l; } // réplique entre guillemets : dialogue direct
    if (analyserLigne(l).type !== 'texte') return l; // déjà Lonelog
    if (m.qui.type === 'perso') return `PJ (${m.qui.nom}) : "${l}"`;
    if (m.qui.type === 'meta') return `(${l})`;
    return l; // narration du MJ
  });
}

// Le fichier d'une ou plusieurs sessions.
export function versTexte(titre: string, sessions: readonly SessionTexte[], format: FormatExport, maintenant: number): string {
  const md = format === 'markdown';
  const sortie: string[] = [];
  const seule = sessions.length === 1 && sessions[0].titre === titre; // une session seule : pas de titre de journal en double
  if (md) sortie.push('---', `title: ${titre.replace(/\n/g, ' ')}`, `last_update: ${dateIso(maintenant)}`, '---', '', ...(seule ? [] : [`# ${titre}`, '']));
  else if (!seule) sortie.push(`=== Journal de campagne : ${titre} ===`, '');
  for (const s of sessions) {
    const date = dateIso(s.debut) || dateIso(s.fin);
    sortie.push(md ? `## ${s.titre}` : `=== ${s.titre} ===`);
    if (date) sortie.push(md ? `*Date : ${date}*` : `[Date] ${date}`);
    sortie.push('');
    let bloc: string[] = []; // lignes de notation en attente (un bloc de code par suite de lignes)
    const vider = (): void => { if (bloc.length === 0) return; if (md) sortie.push('```', ...bloc, '```', ''); else sortie.push(...bloc, ''); bloc = []; };
    for (const m of s.messages) for (const l of lignesDuMessage(m)) {
      const a = analyserLigne(l);
      if (a.type === 'scene') { vider(); sortie.push(md ? `### ${l}` : l, ''); } // une scène ouvre un titre
      else if (a.type === 'texte' && md) { vider(); sortie.push(l, ''); } // narration : prose entre les blocs
      else bloc.push(l);
    }
    vider();
  }
  return `${sortie.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd()}\n`;
}

// Le nom d'un fichier sûr d'après un titre.
export function nomFichier(titre: string, format: FormatExport): string {
  const base = titre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'journal';
  return `${base}${format === 'markdown' ? '.md' : '.txt'}`;
}

const MJ: Locuteur = { type: 'mj', nom: 'MJ' }; // les lignes importées sont dites par le MJ

// Lit un fichier Lonelog (Markdown ou carnet). Rend le titre et les sessions ; null si trop gros. Sans titre de session : une seule session.
export function depuisTexte(brut: string, nouvelId: () => string, maintenant: number): { titre: string; sessions: SessionTexte[] } | null {
  if (brut.length > IMPORT_MAX_CARACTERES) return null;
  const lignes = brut.replace(/\r\n?/g, '\n').split('\n');
  let i = 0, titre = '';
  if (lignes[0]?.trim() === '---') { // front matter YAML
    const fin = lignes.indexOf('---', 1);
    if (fin > 0) { for (const l of lignes.slice(1, fin)) { const m = /^title:\s*(.+)$/.exec(l); if (m) titre = m[1].trim(); } i = fin + 1; }
  }
  const sessions: SessionTexte[] = [];
  type Cur = { titre: string; date: number; lignes: string[] };
  const etat: { c: Cur | null } = { c: null }; // la session en cours de lecture
  const ouvrir = (t: string): void => { etat.c = { titre: t, date: 0, lignes: [] }; };
  const fermer = (): void => {
    const c = etat.c;
    if (!c) return;
    const messages: MessageChat[] = [];
    for (const l of c.lignes) { const m = messageTexte(nouvelId(), c.date || maintenant, MJ, l); if (m) messages.push(m); }
    sessions.push({ titre: titreSur(c.titre, sessions.length + 1), debut: c.date, fin: c.date || maintenant, messages });
    etat.c = null;
  };
  let dansBloc = false;
  for (; i < lignes.length; i++) {
    const l = lignes[i], t = l.trim();
    if (t.startsWith('```')) { dansBloc = !dansBloc; continue; } // clôture de code : le contenu est gardé tel quel
    if (!dansBloc) {
      const h1 = /^#\s+(.+)$/.exec(t), camp = /^=== Journal de campagne\s*:\s*(.+?)\s*===$/.exec(t);
      if (h1 && titre === '') { titre = h1[1].trim(); continue; }
      if (h1 || camp) { if (camp && titre === '') titre = camp[1]; continue; }
      const h2 = /^##\s+(.+)$/.exec(t), an = /^===\s*(.+?)\s*===$/.exec(t);
      if (h2 || an) { fermer(); ouvrir((h2 ?? an)![1]); continue; }
      const h3 = /^###\s+(.+)$/.exec(t);
      if (h3) { if (!etat.c) ouvrir('Session importée'); etat.c!.lignes.push(h3[1]); continue; }
      const date = /^\*?\[?Date\s*[:\]]\s*\*?\s*(\d{4})-(\d{2})-(\d{2})/i.exec(t.replace(/^\*/, '')) ?? /^\[Date\]\s*(\d{4})-(\d{2})-(\d{2})/.exec(t);
      if (date && etat.c) { const d = new Date(Number(date[1]), Number(date[2]) - 1, Number(date[3]), 12).getTime(); if (!Number.isNaN(d)) etat.c.date = d; continue; }
      if (/^\[(Durée|Scènes|Résumé|Objectifs|Ambiance|Notes|Fils)\]/.test(t) || /^\*Date\s*:/.test(t)) continue; // métadonnées d'en-tête
    }
    if (t === '') continue;
    if (!etat.c) ouvrir('Session importée');
    etat.c!.lignes.push(t);
  }
  fermer();
  return { titre: titre || 'Journal importé', sessions: sessions.filter((s) => s.messages.length > 0) };
}
