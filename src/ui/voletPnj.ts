// Sous-section « PNJ » du menu Personnages : les adversaires et PNJ de L'Anneau Unique (liste, dossiers, création, renommer, dupliquer, supprimer, couleur).
// Les données (src/pj/adversaire.ts) sont pures ; ici, uniquement le DOM et le stockage.
import { adversaireDe, bibliothequePnj, enregistrerAdversaire, remplacerBibliothequePnj, surChangementPnj } from '../state/pnjAnneau'; // bibliothèque des PNJ
import { armerGlisser, brancherRangeur } from './pontCartes'; // glisser dans un dossier
import { ajouterDossierPj, cheminPj, deplacerDossierPj, deplacerFichePj, dossiersDePj, fichesDePj, renommerDossierPj, supprimerDossierPj } from '../pj/dossiersPj'; // dossiers (communs aux PJ)
import { teinteSuivante, COULEURS_PERSO } from '../pj/couleurs'; // couleurs
import { ajouterCatalogue } from '../pj/catalogueAdversaires'; // adversaires du livre
import { fichesDuMenu, ajouterAdv, colorerAdv, dupliquerAdv, ficheAdvVierge, renommerAdv, supprimerAdv, type BibliothequeAdv, type FicheAdversaire } from '../pj/adversaire'; // fiches
import { choisirAction, choisirDossier, confirmer, saisirTexte } from './dialogue'; // boîtes
import { byId, el } from './dom'; // éléments
import { ouvrirAdversaire } from './ficheAdversaire'; // fiche en grand
import { oeilSauron } from './oeilSauron'; // icône des PNJ à Haine
import { teinte as teinteRepli } from '../table/jetons'; // teinte de repli
import { showToast } from './toast'; // messages

const SOURCE = 'volet-pnj'; // qui écrit

// Branche le sous-menu « PNJ › L'Anneau Unique ».
export function initVoletPnj(): void {
  const liste = byId('pnj-liste'); const lieu = byId('pnj-lieu'); // zone de la liste, « Dans : … »
  const appliquer = (n: BibliothequeAdv): void => { if (!remplacerBibliothequePnj(n, SOURCE)) showToast("Impossible d'enregistrer les PNJ (stockage plein ?).", 'error'); dessiner(); };
  const nouvelId = (): string => crypto.randomUUID();
  const ouverts = new Set<string>(); let courant: string | null = null; // dossiers dépliés, dossier choisi
  const pourChoix = (b: BibliothequeAdv): Parameters<typeof choisirDossier>[1] => ({ version: 1, dossiers: b.dossiers, cartes: [] }); // « Déplacer vers… »

  const ouvrir = async (id: string): Promise<void> => {
    const f = adversaireDe(id); if (!f) return;
    await ouvrirAdversaire({ fiche: f, enregistrer: (m: FicheAdversaire) => { enregistrerAdversaire(m, 'dialogue'); } }); // édition sur place
    dessiner(); // le nom a pu changer
  };
  const renommer = async (id: string): Promise<void> => { const f = adversaireDe(id); if (!f) return; const n = await saisirTexte('Renommer le PNJ', f.nom); if (n !== null) appliquer(renommerAdv(bibliothequePnj(), id, n, Date.now())); };
  const actions = async (id: string): Promise<void> => {
    const f = adversaireDe(id); if (!f) return;
    const a = await choisirAction(`PNJ « ${f.nom} »`, ['Ouvrir la fiche', 'Renommer', 'Dupliquer', 'Supprimer', 'Déplacer vers…', 'Couleur…']);
    if (a === 0) await ouvrir(id);
    else if (a === 1) await renommer(id);
    else if (a === 2) { appliquer(dupliquerAdv(bibliothequePnj(), id, nouvelId(), Date.now())); showToast('PNJ dupliqué.', 'ok'); }
    else if (a === 3 && (await confirmer('Supprimer le PNJ ?', `« ${f.nom} » sera supprimé. C'est définitif.`, 'Supprimer'))) appliquer(supprimerAdv(bibliothequePnj(), id));
    else if (a === 5) { const c = await choisirAction(`Couleur de « ${f.nom} »`, COULEURS_PERSO.map((x) => x.nom)); if (c !== null) appliquer(colorerAdv(bibliothequePnj(), id, COULEURS_PERSO[c].teinte)); }
    else if (a === 4) { const r = await choisirDossier(`Déplacer « ${f.nom} » vers…`, pourChoix(bibliothequePnj()), null); if (r) appliquer(deplacerFichePj(bibliothequePnj(), id, r.id)); }
  };
  const actionsDossier = async (id: string): Promise<void> => {
    const d = bibliothequePnj().dossiers.find((x) => x.id === id); if (!d) return;
    const a = await choisirAction(`Dossier « ${d.nom} »`, ['Renommer', 'Déplacer vers…', 'Supprimer (le contenu remonte)']);
    if (a === 0) { const n = await saisirTexte('Renommer le dossier', d.nom); if (n !== null) appliquer(renommerDossierPj(bibliothequePnj(), id, n)); }
    else if (a === 1) { const r = await choisirDossier(`Déplacer « ${d.nom} » vers…`, pourChoix(bibliothequePnj()), id); if (r) appliquer(deplacerDossierPj(bibliothequePnj(), id, r.id)); }
    else if (a === 2 && (await confirmer('Supprimer le dossier ?', `« ${d.nom} » sera supprimé ; ses PNJ et sous-dossiers remontent d'un niveau, rien n'est perdu.`, 'Supprimer'))) { if (courant === id) courant = d.parent; appliquer(supprimerDossierPj(bibliothequePnj(), id)); }
  };
  const bouton = (libelle: string, texte: string, clic: () => void): HTMLButtonElement => { const b = el('button', 'icon-btn cartes-plus', texte); b.type = 'button'; b.setAttribute('aria-label', libelle); b.addEventListener('click', (e) => { e.stopPropagation(); clic(); }); return b; };

  // Dessine l'arbre : dossiers puis PNJ, niveau par niveau.
  function dessiner(): void {
    liste.replaceChildren(); const bib = fichesDuMenu(bibliothequePnj()); // sans les photocopies posées sur la table
    lieu.textContent = `Dans : ${cheminPj(bib, courant)}`;
    const remplir = (parent: string | null, niveau: number): void => {
      for (const d of dossiersDePj(bib, parent)) {
        const ouvert = ouverts.has(d.id);
        const l = el('div', 'cartes-ligne cartes-dossier' + (courant === d.id ? ' choisi' : '')); l.style.paddingLeft = `${4 + niveau * 14}px`; l.dataset.zone = 'pnj'; l.dataset.dossier = d.id; // cible de dépôt
        const nom = el('button', 'cartes-nom'); nom.type = 'button';
        const n = bib.fiches.filter((f) => f.dossier === d.id).length + bib.dossiers.filter((x) => x.parent === d.id).length;
        nom.textContent = `${ouvert ? '▾' : '▸'} 📁 ${d.nom} (${n})`;
        const aGlisseD = armerGlisser(nom, () => null, () => undefined, () => ({ zone: 'pnj', kind: 'dossier', id: d.id, nom: d.nom }));
        nom.addEventListener('click', () => { if (aGlisseD()) return; if (ouverts.has(d.id)) ouverts.delete(d.id); else ouverts.add(d.id); courant = d.id; dessiner(); });
        l.append(nom, bouton(`Actions du dossier ${d.nom}`, '⋯', () => void actionsDossier(d.id))); liste.append(l);
        if (ouvert) remplir(d.id, niveau + 1);
      }
      for (const f of fichesDePj(bib, parent)) {
        const l = el('div', 'cartes-ligne'); l.style.paddingLeft = `${4 + niveau * 14}px`;
        const nom = el('button', 'cartes-nom pj-nom'); nom.type = 'button';
        const pastille = el('span', 'pj-pastille'); pastille.style.setProperty('--jeton-teinte', String(typeof f.teinte === 'number' ? f.teinte : teinteRepli(f.id)));
        const titre = el('span', 'pj-titre'); if (f.moral === 'haine') titre.append(oeilSauron()); titre.append(document.createTextNode(f.nom)); // l'œil juste avant le nom si Haine
        nom.append(pastille, titre, el('span', 'pj-detail', [f.famille, `niveau ${f.niveau}`].filter((x) => x).join(' · ')));
        const aGlisse = armerGlisser(l, () => ({ adversaire: { advId: f.id }, nom: f.nom }), () => undefined, () => ({ zone: 'pnj', kind: 'perso', id: f.id, nom: f.nom })); // glisser : sur la table (photocopie « Nom #n ») ou dans un dossier
        nom.addEventListener('click', () => { if (!aGlisse()) void ouvrir(f.id); });
        const crayon = el('button', 'icon-btn cartes-plus', '✎'); crayon.type = 'button'; crayon.title = 'Renommer'; crayon.setAttribute('aria-label', `Renommer ${f.nom}`);
        crayon.addEventListener('click', (e) => { e.stopPropagation(); void renommer(f.id); });
        l.append(nom, crayon, bouton(`Actions de ${f.nom}`, '⋯', () => void actions(f.id))); liste.append(l);
      }
    };
    remplir(null, 0);
    if (bib.fiches.length === 0 && bib.dossiers.length === 0) liste.append(el('p', 'section-titre', 'Aucun PNJ pour le moment.'));
  }

  byId('btn-pnj-nouveau').addEventListener('click', () => { // « Nouveau PNJ » : une fiche vierge dans le dossier choisi, ouverte tout de suite
    const f = { ...ficheAdvVierge(nouvelId(), 'Nouveau PNJ', Date.now()), dossier: courant, teinte: teinteSuivante(bibliothequePnj().fiches.map((x) => x.teinte)) };
    if (courant !== null) ouverts.add(courant);
    appliquer(ajouterAdv(bibliothequePnj(), f)); void ouvrir(f.id);
  });
  byId('btn-pnj-catalogue').addEventListener('click', () => { // remet les adversaires du livre qui manquent (sans toucher aux autres)
    const avant = bibliothequePnj(); const apres = ajouterCatalogue(avant, Date.now()); const n = apres.fiches.length - avant.fiches.length;
    appliquer(apres); showToast(n > 0 ? `${n} adversaire${n > 1 ? 's' : ''} du livre ajouté${n > 1 ? 's' : ''}.` : 'Tous les adversaires du livre sont déjà là.', 'ok');
  });
  byId('btn-pnj-dossier').addEventListener('click', () => { void (async () => { const n = await saisirTexte('Nouveau dossier', ''); if (n === null) return; if (courant !== null) ouverts.add(courant); appliquer(ajouterDossierPj(bibliothequePnj(), nouvelId(), n, courant)); })(); });
  const racine = byId('btn-pnj-racine'); racine.dataset.zone = 'pnj'; racine.dataset.dossier = ''; racine.parentElement?.setAttribute('data-zone', 'pnj');
  racine.addEventListener('click', () => { courant = null; dessiner(); });
  brancherRangeur('pnj', (r, cible) => { // glisser-déposer dans un dossier ou à la racine
    const avant = bibliothequePnj(); const apres = r.kind === 'dossier' ? deplacerDossierPj(avant, r.id, cible) : deplacerFichePj(avant, r.id, cible);
    if (apres === avant) { showToast('Impossible de ranger ici (un dossier ne va pas dans lui-même).', 'error'); return; }
    if (cible !== null) ouverts.add(cible);
    appliquer(apres); showToast(`« ${r.nom} » rangé dans ${cheminPj(apres, cible)}.`, 'ok');
  });
  surChangementPnj((source) => { if (source !== SOURCE) dessiner(); });
  dessiner();
}
