// Section « Tables » du volet : plusieurs parties. Créer, ouvrir (la page se recharge), renommer, dupliquer, exporter en fichier, importer, supprimer.
// Les calculs sont dans src/table/tables.ts (pur) et le stockage dans src/state/tables.ts ; ici, uniquement le DOM.
import { creer, dupliquer, importer, ouvrir, registre, renommer, supprimer, texteExport } from '../state/tables'; // gestion des tables
import { tableActive } from '../state/storage'; // table ouverte
import { choisirAction, confirmer, saisirTexte } from './dialogue'; // boîtes
import { byId, el } from './dom'; // éléments
import { showToast } from './toast'; // messages
import { choisirFichierTexte, telecharger } from './telecharger'; // fichiers

// Branche la section « Tables ».
export function initVoletTables(): void {
  const liste = byId('tables-liste'); // zone de la liste

  // Exporte une table dans un fichier à télécharger.
  const exporter = async (id: string): Promise<void> => {
    const t = await texteExport(id); // contenu
    if (!t) { showToast('Table introuvable.', 'error'); return; }
    telecharger(t.fichier, t.texte, 'application/json'); // le navigateur propose d'enregistrer
    showToast(t.manquantes > 0 ? `Table exportée (${t.manquantes} image(s) introuvable(s) n'ont pas pu être incluses).` : 'Table exportée : ouvre le fichier sur un autre appareil avec ⬆.', t.manquantes > 0 ? 'info' : 'ok');
  };
  // Importe un fichier comme nouvelle table, puis propose de l'ouvrir.
  const importerFichier = async (): Promise<void> => {
    const f = await choisirFichierTexte('.json,application/json'); if (!f) return; // annulé
    const r = await importer(f.texte); // lecture, contrôle, écriture
    if (typeof r === 'string') { showToast(r, 'error'); return; } // refusé
    dessiner(); // la nouvelle table apparaît
    if (await confirmer('Table importée', `« ${r.nom} » est dans ta liste. L'ouvrir maintenant ? (la page se recharge)`, 'Ouvrir')) ouvrir(r.id);
  };
  // Menu d'une table.
  const actions = async (id: string): Promise<void> => {
    const t = registre().tables.find((x) => x.id === id); if (!t) return; // la table
    const active = id === tableActive; // ouverte ?
    const a = await choisirAction(`Table « ${t.nom} »`, [active ? 'Ouverte actuellement' : 'Ouvrir', 'Renommer', 'Dupliquer', 'Exporter dans un fichier', 'Supprimer']); // choix
    if (a === 0 && !active) ouvrir(id);
    else if (a === 1) { const n = await saisirTexte('Renommer la table', t.nom); if (n !== null && renommer(id, n)) dessiner(); }
    else if (a === 2) { const r = await dupliquer(id); if (typeof r === 'string') showToast(r, 'error'); else { showToast(`Copie créée : « ${r.nom} ».`, 'ok'); dessiner(); } }
    else if (a === 3) await exporter(id);
    else if (a === 4) {
      if (active) { showToast("Ouvre une autre table avant de supprimer celle-ci.", 'info'); return; } // la table ouverte ne se supprime pas
      if (registre().tables.length <= 1) { showToast('Il faut garder au moins une table.', 'info'); return; }
      if (await confirmer('Supprimer la table ?', `« ${t.nom} » sera supprimée avec ses cartes, fiches, jetons et son journal. C'est définitif : exporte-la d'abord si tu veux la garder.`, 'Supprimer')) { if (await supprimer(id)) dessiner(); else showToast('Suppression impossible.', 'error'); }
    }
  };
  // Dessine la liste.
  function dessiner(): void {
    liste.replaceChildren();
    for (const t of registre().tables) {
      const active = t.id === tableActive; // ouverte ?
      const l = el('div', 'cartes-ligne' + (active ? ' choisi' : '')); // ligne
      const nom = el('button', 'cartes-nom'); nom.type = 'button';
      nom.textContent = `${active ? '● ' : ''}${t.nom}`; // texte sûr (jamais de HTML)
      nom.title = active ? 'Table ouverte' : 'Ouvrir cette table';
      nom.addEventListener('click', () => { if (!active) ouvrir(t.id); }); // toucher = ouvrir
      const plus = el('button', 'icon-btn cartes-plus', '⋯'); plus.type = 'button'; plus.setAttribute('aria-label', `Actions de la table ${t.nom}`);
      plus.addEventListener('click', (e) => { e.stopPropagation(); void actions(t.id); });
      l.append(nom, plus); liste.append(l);
    }
  }
  byId('btn-table-nouvelle').addEventListener('click', () => {
    void (async () => {
      const n = await saisirTexte('Nom de la nouvelle table (une autre partie, vide)', '', 'Créer'); // nom
      if (n === null || n.trim() === '') return; // annulé
      creer(n); // crée et ouvre (la page se recharge)
    })();
  });
  byId('btn-table-importer').addEventListener('click', () => void importerFichier());
  dessiner(); // première liste
}
