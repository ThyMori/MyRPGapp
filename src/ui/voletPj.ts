// Section « PJ » du volet : les fiches de personnages, rangées par jeu. Premier sous-menu : L'Anneau Unique (liste, création, renommer, dupliquer, supprimer).
// Les données (src/pj/) sont pures ; ici, uniquement le DOM et le stockage.
import { teinteDePerso, bibliotheque, enregistrerFiche, remplacerBibliotheque, surChangement } from '../state/pjAnneau'; // bibliothèque partagée avec la table
import { armerGlisser, brancherRangeur } from './pontCartes'; // glisser vers la table ou dans un dossier
import { ajouterDossierPj, cheminPj, deplacerDossierPj, deplacerFichePj, dossiersDePj, fichesDePj, renommerDossierPj, supprimerDossierPj } from '../pj/dossiersPj'; // dossiers
import { teinteSuivante, COULEURS_PERSO } from '../pj/couleurs'; // couleurs des personnages
import { colorerFiche, ajouterFiche, dupliquerFiche, ficheVierge, renommerFiche, supprimerFiche, type BibliothequePj, type FicheAnneau } from '../pj/anneau'; // liste et fiches
import { choisirAction, choisirDossier, confirmer, saisirTexte } from './dialogue'; // boîtes
import { byId, el } from './dom'; // éléments
import { ouvrirFiche } from './ficheAnneau'; // fiche en grand
import { showToast } from './toast'; // messages

const SOURCE = 'volet'; // qui écrit (pour la table)

// Branche le sous-menu « L'Anneau Unique ».
export function initVoletPj(): void {
  const liste = byId('pj-anneau-liste'); // zone de la liste
  const appliquer = (n: BibliothequePj): void => { if (!remplacerBibliotheque(n, SOURCE)) showToast("Impossible d'enregistrer les personnages (stockage plein ?).", 'error'); dessiner(); }; // met à jour, sauvegarde, redessine
  const nouvelId = (): string => crypto.randomUUID(); // identifiant neuf
  const ouverts = new Set<string>(); // dossiers dépliés
  let courant: string | null = null; // dossier choisi (là où vont les nouveaux personnages et dossiers)
  const lieu = byId('pj-lieu'); // « Dans : … »
  const pourChoix = (b: BibliothequePj): Parameters<typeof choisirDossier>[1] => ({ version: 1, dossiers: b.dossiers, cartes: [] }); // la boîte « Déplacer vers… » lit la même forme que les cartes

  // Ouvre une fiche en grand ; chaque changement est enregistré dans la liste.
  const ouvrir = async (id: string): Promise<void> => {
    const f = bibliotheque().fiches.find((x) => x.id === id); // la fiche
    if (!f) return;
    await ouvrirFiche({ fiche: f, enregistrer: (m: FicheAnneau) => { enregistrerFiche(m, 'dialogue'); } }); // édition sur place
    dessiner(); // le nom a pu changer
  };
  const renommer = async (id: string): Promise<void> => {
    const f = bibliotheque().fiches.find((x) => x.id === id); // la fiche
    if (!f) return;
    const n = await saisirTexte('Renommer le personnage', f.nom); // nouveau nom
    if (n !== null) appliquer(renommerFiche(bibliotheque(), id, n, Date.now())); // enregistre
  };
  const actions = async (id: string): Promise<void> => {
    const f = bibliotheque().fiches.find((x) => x.id === id); // la fiche
    if (!f) return;
    const a = await choisirAction(`Personnage « ${f.nom} »`, ['Ouvrir la fiche', 'Renommer', 'Dupliquer', 'Supprimer', 'Déplacer vers…', 'Couleur…']); // choix
    if (a === 0) await ouvrir(id);
    else if (a === 1) await renommer(id);
    else if (a === 2) { appliquer(dupliquerFiche(bibliotheque(), id, nouvelId(), Date.now())); showToast('Personnage dupliqué.', 'ok'); }
    else if (a === 3 && (await confirmer('Supprimer le personnage ?', `« ${f.nom} » sera supprimé. C'est définitif.`, 'Supprimer'))) appliquer(supprimerFiche(bibliotheque(), id)); // confirmé
    else if (a === 5) { const c = await choisirAction(`Couleur de « ${f.nom} »`, COULEURS_PERSO.map((x) => x.nom)); if (c !== null) appliquer(colorerFiche(bibliotheque(), id, COULEURS_PERSO[c].teinte)); } // couleur du jeton, du médaillon et du chat
    else if (a === 4) { const r = await choisirDossier(`Déplacer « ${f.nom} » vers…`, pourChoix(bibliotheque()), null); if (r) appliquer(deplacerFichePj(bibliotheque(), id, r.id)); } // déplacer
  };

  // Actions d'un dossier.
  const actionsDossier = async (id: string): Promise<void> => {
    const d = bibliotheque().dossiers.find((x) => x.id === id); if (!d) return; // le dossier
    const a = await choisirAction(`Dossier « ${d.nom} »`, ['Renommer', 'Déplacer vers…', 'Supprimer (le contenu remonte)']); // choix
    if (a === 0) { const n = await saisirTexte('Renommer le dossier', d.nom); if (n !== null) appliquer(renommerDossierPj(bibliotheque(), id, n)); }
    else if (a === 1) { const r = await choisirDossier(`Déplacer « ${d.nom} » vers…`, pourChoix(bibliotheque()), id); if (r) appliquer(deplacerDossierPj(bibliotheque(), id, r.id)); }
    else if (a === 2 && (await confirmer('Supprimer le dossier ?', `« ${d.nom} » sera supprimé ; ses personnages et sous-dossiers remontent d'un niveau, rien n'est perdu.`, 'Supprimer'))) {
      if (courant === id) courant = d.parent; // le dossier choisi disparaît
      appliquer(supprimerDossierPj(bibliotheque(), id));
    }
  };
  const bouton = (libelle: string, texte: string, clic: () => void): HTMLButtonElement => { // petit bouton de ligne
    const b = el('button', 'icon-btn cartes-plus', texte); b.type = 'button'; b.setAttribute('aria-label', libelle);
    b.addEventListener('click', (e) => { e.stopPropagation(); clic(); }); return b;
  };

  // Dessine l'arbre : dossiers puis personnages, niveau par niveau.
  function dessiner(): void {
    liste.replaceChildren();
    const bib = bibliotheque(); // la bibliothèque
    lieu.textContent = `Dans : ${cheminPj(bib, courant)}`; // où vont les nouveautés
    const remplir = (parent: string | null, niveau: number): void => {
      for (const d of dossiersDePj(bib, parent)) {
        const ouvert = ouverts.has(d.id); // déplié ?
        const l = el('div', 'cartes-ligne cartes-dossier' + (courant === d.id ? ' choisi' : '')); l.style.paddingLeft = `${4 + niveau * 14}px`; // retrait
        l.dataset.zone = 'pj'; l.dataset.dossier = d.id; // cible de dépôt : ranger ici
        const nom = el('button', 'cartes-nom'); nom.type = 'button';
        const n = bib.fiches.filter((f) => f.dossier === d.id).length + bib.dossiers.filter((x) => x.parent === d.id).length; // contenu direct
        nom.textContent = `${ouvert ? '▾' : '▸'} 📁 ${d.nom} (${n})`; // texte sûr
        const aGlisseD = armerGlisser(nom, () => null, () => undefined, () => ({ zone: 'pj', kind: 'dossier', id: d.id, nom: d.nom })); // glisser le dossier dans un autre
        nom.addEventListener('click', () => { if (aGlisseD()) return; if (ouverts.has(d.id)) ouverts.delete(d.id); else ouverts.add(d.id); courant = d.id; dessiner(); });
        l.append(nom, bouton(`Actions du dossier ${d.nom}`, '⋯', () => void actionsDossier(d.id))); liste.append(l);
        if (ouvert) remplir(d.id, niveau + 1);
      }
      for (const f of fichesDePj(bib, parent)) {
        const l = el('div', 'cartes-ligne'); l.style.paddingLeft = `${4 + niveau * 14}px`; // retrait
        const nom = el('button', 'cartes-nom pj-nom'); nom.type = 'button';
        const pastille = el('span', 'pj-pastille'); pastille.style.setProperty('--jeton-teinte', String(teinteDePerso(f.id))); // sa couleur
        nom.append(pastille, el('span', 'pj-titre', f.nom), el('span', 'pj-detail', [f.culture, f.vocation].filter((x) => x).join(' · ')));
        const aGlisse = armerGlisser(l, () => ({ fiche: { jeu: 'anneau', persoId: f.id }, nom: f.nom }), () => undefined, () => ({ zone: 'pj', kind: 'perso', id: f.id, nom: f.nom })); // glisser : sur la table (pose la fiche) ou dans un dossier
        nom.addEventListener('click', () => { if (!aGlisse()) void ouvrir(f.id); });
        const crayon = el('button', 'icon-btn cartes-plus', '✎'); crayon.type = 'button'; crayon.title = 'Renommer'; crayon.setAttribute('aria-label', `Renommer ${f.nom}`);
        crayon.addEventListener('click', (e) => { e.stopPropagation(); void renommer(f.id); });
        l.append(nom, crayon, bouton(`Actions de ${f.nom}`, '⋯', () => void actions(f.id))); liste.append(l);
      }
    };
    remplir(null, 0);
    if (bib.fiches.length === 0 && bib.dossiers.length === 0) liste.append(el('p', 'section-titre', 'Aucun personnage pour le moment.'));
  }

  // « Nouveau personnage » : une fiche vierge dans le dossier choisi, ouverte tout de suite (on la remplit à la main).
  byId('btn-pj-anneau-nouveau').addEventListener('click', () => {
    const f = { ...ficheVierge(nouvelId(), 'Nouveau personnage', Date.now()), dossier: courant, teinte: teinteSuivante(bibliotheque().fiches.map((x) => x.teinte)) }; // fiche vide, avec une couleur bien différente des autres
    if (courant !== null) ouverts.add(courant); // montre le dossier où elle arrive
    appliquer(ajouterFiche(bibliotheque(), f)); // rangée en tête
    void ouvrir(f.id); // montre la fiche
  });
  byId('btn-pj-anneau-dossier').addEventListener('click', () => { // « Nouveau dossier » dans le dossier choisi
    void (async () => {
      const n = await saisirTexte('Nouveau dossier', ''); if (n === null) return; // annulé
      if (courant !== null) ouverts.add(courant);
      appliquer(ajouterDossierPj(bibliotheque(), nouvelId(), n, courant));
    })();
  });
  const racine = byId('btn-pj-racine'); racine.dataset.zone = 'pj'; racine.dataset.dossier = ''; racine.parentElement?.setAttribute('data-zone', 'pj'); // la ligne « Dans : … (racine) » est la cible de la racine
  racine.addEventListener('click', () => { courant = null; dessiner(); });
  brancherRangeur('pj', (r, cible) => { // glisser-déposer dans un dossier ou à la racine
    const avant = bibliotheque();
    const apres = r.kind === 'dossier' ? deplacerDossierPj(avant, r.id, cible) : deplacerFichePj(avant, r.id, cible);
    if (apres === avant) { showToast('Impossible de ranger ici (un dossier ne va pas dans lui-même).', 'error'); return; } // refusé
    if (cible !== null) ouverts.add(cible); // on montre où c'est allé
    appliquer(apres); showToast(`« ${r.nom} » rangé dans ${cheminPj(apres, cible)}.`, 'ok');
  });
  surChangement((source) => { if (source !== SOURCE) dessiner(); }); // la table ou la fiche en grand a changé un nom, une culture…
  dessiner(); // premier dessin
}
