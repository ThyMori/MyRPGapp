// Menu « Sessions » du volet : les sessions du chat clôturées (archivées), à relire, renommer ou supprimer. Les données sont dans src/table/sessions.ts.
import type { EtatTable } from '../table/etat'; // état de la table
import { importerSessions, recentesD, renommerArchive, supprimerArchive, type SessionArchivee } from '../table/sessions'; // sessions
import { depuisTexte } from '../table/exportLonelog'; // import
import { exporterSession } from './exportSessions'; // export
import { choisirFichierTexte } from '../ui/telecharger'; // lecture d'un fichier
import { choisirAction, confirmer, saisirTexte } from '../ui/dialogue'; // boîtes
import { byId, el } from '../ui/dom'; // éléments
import { creerMessage } from '../ui/messageChat'; // dessin d'un message
import { showToast } from '../ui/toast'; // messages

// Ce que la table fournit.
export interface FournituresSessions { etat: EtatTable; sauver: () => void }
// Ce que le menu rend.
export interface SessionsTable { rafraichir: () => void }

// « 20/12/2026 » d'une date (vide si absurde).
function jour(t: number): string {
  const d = new Date(t);
  return Number.isNaN(d.getTime()) || t === 0 ? '' : d.toLocaleDateString('fr-FR');
}

// Branche le menu « Sessions ».
export function initSessions(f: FournituresSessions): SessionsTable {
  const liste = byId('sessions-liste'); // zone de la liste
  const chat = f.etat.chat;

  // Lecture d'une session archivée, sans pouvoir la modifier.
  const lire = (s: SessionArchivee): void => {
    const d = document.createElement('dialog'); d.className = 'dialogue dialogue-session';
    const h = el('h2', '', `${s.titre}`);
    const sous = el('p', 'section-titre', `${s.debut && jour(s.debut) !== jour(s.fin) ? `${jour(s.debut)} → ` : ''}${jour(s.fin)} · ${s.messages.length} message${s.messages.length > 1 ? 's' : ''}`);
    const corps = el('div', 'session-lecture');
    s.messages.forEach((m, i) => corps.append(creerMessage(m, chat.lonelog, undefined, i > 0 ? s.messages[i - 1] : undefined)));
    const pied = el('div', 'dialogue-pied'); const fermer = el('button', 'btn btn-primary', 'Fermer'); fermer.type = 'button'; fermer.addEventListener('click', () => d.close()); pied.append(fermer);
    d.append(h, sous, corps, pied); d.addEventListener('close', () => d.remove());
    document.body.append(d); d.showModal();
    corps.scrollTop = corps.scrollHeight; // on arrive à la fin de la session
  };

  const actions = async (s: SessionArchivee): Promise<void> => {
    const a = await choisirAction(`Session « ${s.titre} »`, ['Lire la session', 'Renommer', 'Supprimer', 'Exporter (Markdown)', 'Exporter (carnet papier)']);
    if (a === 0) lire(s);
    else if (a === 1) { const n = await saisirTexte('Renommer la session', s.titre); if (n !== null) { chat.sessions = renommerArchive(chat.sessions, s.id, n); f.sauver(); dessiner(); } }
    else if (a === 3 || a === 4) exporterSession([s], s.titre, a === 3 ? 'markdown' : 'carnet');
    else if (a === 2 && (await confirmer('Supprimer la session ?', `« ${s.titre} » sera supprimée avec ses ${s.messages.length} messages. C'est définitif.`, 'Supprimer'))) { chat.sessions = supprimerArchive(chat.sessions, s.id); f.sauver(); dessiner(); showToast('Session supprimée.', 'ok'); }
  };

  function dessiner(): void {
    liste.replaceChildren();
    const n = chat.messages.length;
    liste.append(el('p', 'section-titre', `En cours : ${chat.session.titre} (${n} message${n > 1 ? 's' : ''})`));
    for (const s of recentesD(chat.sessions)) {
      const l = el('div', 'cartes-ligne');
      const nom = el('button', 'cartes-nom pj-nom'); nom.type = 'button';
      nom.append(el('span', 'pj-titre', s.titre), el('span', 'pj-detail', `${jour(s.fin)} · ${s.messages.length}`));
      nom.addEventListener('click', () => lire(s));
      const plus = el('button', 'icon-btn cartes-plus', '⋯'); plus.type = 'button'; plus.setAttribute('aria-label', `Actions de la session ${s.titre}`);
      plus.addEventListener('click', (e) => { e.stopPropagation(); void actions(s); });
      l.append(nom, plus); liste.append(l);
    }
    if (chat.sessions.length === 0) liste.append(el('p', 'section-titre', 'Aucune session archivée : « Clôturer la session » dans le menu ⋯ du chat.'));
  }
  // Tout exporter : les sessions archivées puis la session en cours.
  byId('btn-sessions-exporter').addEventListener('click', () => {
    void (async () => {
      const toutes = [...chat.sessions.map((x) => ({ titre: x.titre, debut: x.debut, fin: x.fin, messages: x.messages })), ...(chat.messages.length > 0 ? [{ titre: chat.session.titre, debut: chat.session.debut, fin: Date.now(), messages: chat.messages }] : [])];
      if (toutes.length === 0) { showToast('Rien à exporter : le journal est vide.', 'ok'); return; }
      const a = await choisirAction('Exporter tout le journal', ['Markdown (.md)', 'Carnet papier (.txt)']);
      if (a !== null) exporterSession(toutes, 'Journal de la table', a === 0 ? 'markdown' : 'carnet');
    })();
  });
  // Importer un journal Lonelog : les sessions arrivent dans les archives.
  byId('btn-sessions-importer').addEventListener('click', () => {
    void (async () => {
      const fichier = await choisirFichierTexte(); if (!fichier) return;
      const r = depuisTexte(fichier.texte, () => crypto.randomUUID(), Date.now());
      if (!r) { showToast('Fichier trop gros (2 Mo au plus).', 'error'); return; }
      if (r.sessions.length === 0) { showToast('Aucune ligne Lonelog trouvée dans ce fichier.', 'error'); return; }
      const n = r.sessions.length, lignes = r.sessions.reduce((t, x) => t + x.messages.length, 0);
      if (!(await confirmer('Importer ce journal ?', `« ${r.titre} » : ${n} session${n > 1 ? 's' : ''}, ${lignes} lignes. Elles seront ajoutées aux sessions archivées (rien n'est remplacé).`, 'Importer'))) return;
      chat.sessions = importerSessions(chat.sessions, r.sessions, () => crypto.randomUUID()); f.sauver(); dessiner();
      showToast(`${n} session${n > 1 ? 's' : ''} importée${n > 1 ? 's' : ''}.`, 'ok');
    })();
  });
  dessiner();
  return { rafraichir: dessiner };
}
