// Menu « Oracles » du volet : les oracles rangés par univers puis par thème ; les utiliser (le résultat s'écrit en lignes Lonelog dans le chat), en créer, modifier, dupliquer, exporter et importer.
// Les données (src/table/oracles.ts, oracleArpenteur.ts) sont pures ; ici, uniquement le DOM.
import { oraclesPerso, remplacerOraclesPerso, surChangementOracles } from '../state/oracles'; // oracles personnels
import { ajouterOracles, arbreOracles, copierOracle, enregistrerOracle, exporterOracles, importerOracles, lignesTirage, nettoyerOracle, oracleDe, oracleVierge, supprimerOracle, tirerEntree, tousLesOracles, universEtThemes, type Oracle } from '../table/oracles'; // pur
import { PROBABILITES, PROBABILITE_DEFAUT, lignesOuiNon, type Probabilite } from '../table/oracleArpenteur'; // oracle Oui/Non d'Arpenteur
import { rngSur } from '../table/des'; // hasard sûr
import { boite, bouton, choisirAction, confirmer } from './dialogue'; // boîtes
import { byId, el } from './dom'; // éléments
import { choisirFichierTexte, telecharger } from './telecharger'; // fichiers
import { showToast } from './toast'; // messages
import { creerFeuilleOracle } from './feuilleOracle'; // la feuille d'un oracle
import { armerGlisser } from './pontCartes'; // glisser vers la table

// Ce que le menu demande à la table.
export interface FournituresOracles {
  ecrire: (lignes: string[]) => void; // écrit des lignes Lonelog dans le chat
  lancerDestin: (fin: (face: number) => void) => void; // jette un dé du Destin dans le bac du chat
  questionSaisie: () => string; // la question en cours d'écriture dans le chat (ligne commençant par ?), sinon vide
}

// Un champ avec son libellé.
function champ(libelle: string, controle: HTMLElement): HTMLElement {
  const l = el('label', 'oracle-champ'); l.append(el('span', 'section-titre', libelle), controle); return l;
}

// Branche le menu « Oracles ».
// Ce que le menu rend à la table (feuilles posées).
export interface PiloteOracles {
  utiliser: (oracleId: string) => void; // ouvre la boîte de question puis lance
  auto: (oracleId: string) => void; // lance tout de suite (glyphe lâché sur le chat)
}

export function initVoletOracles(f: FournituresOracles): PiloteOracles {
  const liste = byId('oracles-liste');
  const ouverts = new Set<string>(); // univers et thèmes dépliés
  let proba: Probabilite = PROBABILITE_DEFAUT; // dernière probabilité choisie
  const tous = (): Oracle[] => tousLesOracles(oraclesPerso());
  const nouvelId = (): string => crypto.randomUUID();
  const appliquer = (n: Oracle[]): void => { if (!remplacerOraclesPerso(n)) showToast("Impossible d'enregistrer les oracles (stockage plein ?).", 'error'); }; // le changement redessine la liste

  // ---------- Utiliser un oracle ----------
  const utiliser = (o: Oracle): void => {
    const { d, corps, pied } = boite(o.nom);
    if (o.description) corps.append(el('p', 'section-titre', o.description));
    const q = el('input', 'champ'); q.type = 'text'; q.maxLength = 300; q.value = f.questionSaisie().replace(/^\?\s*/, '');
    q.placeholder = o.type === 'ouinon-arpenteur' ? 'Ta question (« oui » = l\'issue favorable)' : 'Ta question (facultative)';
    corps.append(champ('Question', q));
    let boutonsProba: HTMLButtonElement[] = [];
    if (o.type === 'ouinon-arpenteur') {
      const zone = el('div', 'oracle-proba');
      boutonsProba = PROBABILITES.map((p) => {
        const b = el('button', 'btn', p.nom); b.type = 'button'; b.title = `« Oui » si le dé du Destin donne ${p.seuil} ou plus`; b.setAttribute('aria-pressed', String(p.cle === proba));
        b.addEventListener('click', () => { proba = p.cle; for (const x of boutonsProba) x.setAttribute('aria-pressed', String(x === b)); });
        zone.append(b); return b;
      });
      corps.append(champ('Probabilité du « oui » (moyenne en cas de doute)', zone));
    }
    const lancer = (): void => {
      if (o.type === 'ouinon-arpenteur') {
        if (q.value.trim() === '') { showToast('Écris ta question d\'abord.', 'error'); q.focus(); return; }
        const question = q.value, p = proba; d.close();
        f.lancerDestin((face) => { const l = lignesOuiNon(question, face, p); if (l) f.ecrire(l); });
      } else {
        const t = tirerEntree(o, rngSur); if (!t) return;
        d.close(); f.ecrire(lignesTirage(o, q.value, t.rang)); showToast(`${o.nom} : ${t.entree}`, 'ok');
      }
    };
    q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); lancer(); } });
    pied.append(bouton('Annuler', false, () => d.close()), bouton(o.type === 'ouinon-arpenteur' ? 'Lancer le dé du Destin' : 'Tirer', true, lancer));
    d.showModal(); q.focus();
  };

  // Lancer automatique (glyphe lâché sur le chat) : la question du chat si elle existe, sinon une question générale.
  const auto = (o: Oracle): void => {
    const q = f.questionSaisie().replace(/^\?\s*/, '').replace(/\s*\?$/, '').trim();
    if (o.type === 'ouinon-arpenteur') { const question = q === '' ? 'Oui ou non' : q; f.lancerDestin((face) => { const l = lignesOuiNon(question, face, proba); if (l) f.ecrire(l); }); return; }
    const t = tirerEntree(o, rngSur); if (!t) return;
    f.ecrire(lignesTirage(o, q, t.rang)); showToast(`${o.nom} : ${t.entree}`, 'ok');
  };
  // La feuille de l'oracle, en grand (un clic sur sa ligne) : le glyphe lance.
  const feuille = (o: Oracle): void => {
    const { d, corps, pied } = boite(o.nom);
    const fe = creerFeuilleOracle(o, { lancer: () => { d.close(); utiliser(o); }, auto: () => { d.close(); auto(o); } });
    corps.append(fe); pied.append(bouton('Fermer', false, () => d.close())); d.showModal();
  };

  // ---------- Créer ou modifier un oracle personnel ----------
  const editer = (depart: Oracle | null): void => {
    const o = depart ?? oracleVierge(nouvelId());
    const { d, corps, pied } = boite(depart ? 'Modifier l\'oracle' : 'Nouvel oracle');
    const sugg = universEtThemes(tous());
    const nom = el('input', 'champ'); nom.type = 'text'; nom.maxLength = 80; nom.value = o.nom;
    const univers = el('input', 'champ'); univers.type = 'text'; univers.maxLength = 60; univers.value = o.univers; univers.setAttribute('list', 'oracle-univers');
    const theme = el('input', 'champ'); theme.type = 'text'; theme.maxLength = 60; theme.value = o.theme; theme.setAttribute('list', 'oracle-themes');
    const dlU = el('datalist', ''); dlU.id = 'oracle-univers'; for (const u of sugg.univers) { const op = el('option', ''); op.value = u; dlU.append(op); }
    const dlT = el('datalist', ''); dlT.id = 'oracle-themes'; for (const t of sugg.themes) { const op = el('option', ''); op.value = t; dlT.append(op); }
    const forme = el('select', 'champ'); for (const [v, t] of [['question', 'Réponse à une question  (? … -> réponse)'], ['tirage', 'Tirage dans une table  (tbl: …)']]) { const op = el('option', '', t); op.value = v; forme.append(op); } forme.value = o.forme;
    const desc = el('input', 'champ'); desc.type = 'text'; desc.maxLength = 300; desc.value = o.description;
    const entrees = el('textarea', 'champ champ-long'); entrees.rows = 8; entrees.value = o.entrees.join('\n'); entrees.placeholder = 'Une entrée par ligne (de 2 à 100). Le dé est choisi d\'après leur nombre.';
    const compte = el('p', 'section-titre'); const majCompte = (): void => { const n = entrees.value.split('\n').filter((x) => x.trim() !== '').length; compte.textContent = `${n} entrée${n > 1 ? 's' : ''} → dé à ${Math.max(n, 0)} faces`; }; entrees.addEventListener('input', majCompte); majCompte();
    corps.append(champ('Nom', nom), champ('Univers', univers), champ('Thème', theme), champ('Ce qui s\'écrit dans le chat', forme), champ('À quoi il sert (facultatif)', desc), champ('Entrées', entrees), compte, dlU, dlT);
    pied.append(bouton('Annuler', false, () => d.close()), bouton('Enregistrer', true, () => {
      const n = nettoyerOracle({ nom: nom.value, univers: univers.value, theme: theme.value, forme: forme.value, description: desc.value, entrees: entrees.value.split('\n') }, o.id);
      if (!n) { showToast('Il faut un nom et au moins 2 entrées.', 'error'); return; }
      appliquer(enregistrerOracle(oraclesPerso(), n)); ouverts.add(n.univers); ouverts.add(`${n.univers}|${n.theme}`); d.close();
    }));
    d.showModal(); nom.focus();
  };

  // ---------- Actions d'un oracle ----------
  const exporter = (os: Oracle[], nom: string): void => { telecharger(nom, exporterOracles(os), 'application/json'); showToast('Oracles exportés (fichier JSON).', 'ok'); };
  const actions = async (o: Oracle): Promise<void> => {
    const entrees: { libelle: string; agir: () => void | Promise<void> }[] = [{ libelle: 'Utiliser', agir: () => utiliser(o) }];
    if (!o.integre) entrees.push({ libelle: 'Modifier', agir: () => editer(o) });
    if (o.type === 'table') entrees.push({ libelle: o.integre ? 'Copier pour le modifier' : 'Dupliquer', agir: () => { const c = copierOracle(o, nouvelId()); if (c) { appliquer(enregistrerOracle(oraclesPerso(), c)); ouverts.add(c.univers); ouverts.add(`${c.univers}|${c.theme}`); showToast('Copie créée : tu peux la modifier.', 'ok'); } } });
    if (o.type === 'table') entrees.push({ libelle: 'Exporter cet oracle', agir: () => exporter([o], 'oracle.json') });
    if (!o.integre) entrees.push({ libelle: 'Supprimer', agir: async () => { if (await confirmer('Supprimer l\'oracle ?', `« ${o.nom} » sera supprimé. C'est définitif.`, 'Supprimer')) appliquer(supprimerOracle(oraclesPerso(), o.id)); } });
    const a = await choisirAction(`Oracle « ${o.nom} »`, entrees.map((x) => x.libelle));
    if (a !== null) await entrees[a].agir();
  };

  // ---------- Dessin : univers > thème > oracles ----------
  const ligne = (o: Oracle): HTMLElement => {
    const l = el('div', 'cartes-ligne');
    const nom = el('button', 'cartes-nom pj-nom'); nom.type = 'button'; nom.title = o.description || o.nom;
    nom.append(el('span', 'pj-titre', o.nom), el('span', 'pj-detail', `${o.type === 'ouinon-arpenteur' ? 'dé du Destin' : `d${o.entrees.length}`}${o.integre ? '' : ' · à moi'}`));
    const aGlisse = armerGlisser(nom, () => ({ oracle: { oracleId: o.id }, nom: o.nom }), () => undefined); // glisser la ligne vers la table
    nom.addEventListener('click', () => { if (!aGlisse()) feuille(o); }); // un clic ouvre la feuille
    const plus = el('button', 'icon-btn cartes-plus', '⋯'); plus.type = 'button'; plus.setAttribute('aria-label', `Actions de l'oracle ${o.nom}`);
    plus.addEventListener('click', (e) => { e.stopPropagation(); void actions(o); });
    l.append(nom, plus); return l;
  };
  const groupe = (cle: string, titre: string, n: number, niveau: string): HTMLDetailsElement => {
    const dt = el('details', niveau); dt.open = ouverts.has(cle);
    dt.addEventListener('toggle', () => { if (dt.open) ouverts.add(cle); else ouverts.delete(cle); });
    dt.append(el('summary', '', `${titre} (${n})`)); return dt;
  };
  function dessiner(): void {
    liste.replaceChildren();
    for (const u of arbreOracles(tous())) {
      const du = groupe(u.univers, u.univers, u.themes.reduce((n, t) => n + t.oracles.length, 0), 'oracle-univers');
      for (const t of u.themes) {
        const dt = groupe(`${u.univers}|${t.theme}`, t.theme, t.oracles.length, 'oracle-theme');
        const corps = el('div', 'oracle-lignes'); for (const o of t.oracles) corps.append(ligne(o)); dt.append(corps); du.append(dt);
      }
      liste.append(du);
    }
  }

  // ---------- Boutons du haut : créer, exporter, importer ----------
  byId('btn-oracle-nouveau').addEventListener('click', () => editer(null));
  byId('btn-oracle-exporter').addEventListener('click', () => { if (oraclesPerso().length === 0) { showToast('Aucun oracle personnel à exporter : crée-en un avec ＋.', 'ok'); return; } exporter(oraclesPerso(), 'oracles.json'); });
  byId('btn-oracle-importer').addEventListener('click', () => {
    void (async () => {
      const fichier = await choisirFichierTexte('.json,application/json'); if (!fichier) return;
      const r = importerOracles(fichier.texte, nouvelId);
      if (!r) { showToast('Ce fichier n\'est pas un fichier d\'oracles (ou il est trop gros).', 'error'); return; }
      if (r.oracles.length === 0) { showToast('Aucun oracle valable dans ce fichier (un nom et 2 entrées au moins).', 'error'); return; }
      const n = r.oracles.length;
      if (!(await confirmer('Importer ces oracles ?', `${n} oracle${n > 1 ? 's' : ''} seront ajoutés aux tiens${r.ignores > 0 ? ` (${r.ignores} ignoré${r.ignores > 1 ? 's' : ''}, invalide${r.ignores > 1 ? 's' : ''})` : ''}. Rien n'est remplacé.`, 'Importer'))) return;
      appliquer(ajouterOracles(oraclesPerso(), r.oracles)); for (const o of r.oracles) { ouverts.add(o.univers); ouverts.add(`${o.univers}|${o.theme}`); }
      showToast(`${n} oracle${n > 1 ? 's' : ''} importé${n > 1 ? 's' : ''}.`, 'ok');
    })();
  });
  surChangementOracles(dessiner);
  dessiner();
  const trouve = (id: string): Oracle | undefined => oracleDe(oraclesPerso(), id);
  return { utiliser: (id) => { const o = trouve(id); if (o) utiliser(o); }, auto: (id) => { const o = trouve(id); if (o) auto(o); } };
}
