// Section « Voyage » du volet : les voyages (liste, création, renommer, dupliquer, supprimer, dossiers), à poser sur la table par glisser-déposer.
// Les données (src/pj/) sont pures ; ici, uniquement le DOM et le stockage.
import { bibliothequeVoyages as bibliotheque, enregistrerVoyage, remplacerVoyages, surChangementVoyages } from '../state/voyages'; // bibliothèque partagée avec la table
import { armerGlisser, brancherRangeur } from './pontCartes'; // glisser vers la table ou dans un dossier
import { ajouterDossierPj, cheminPj, deplacerDossierPj, deplacerFichePj, dossiersDePj, fichesDePj, renommerDossierPj, supprimerDossierPj } from '../pj/dossiersPj'; // dossiers
import { ajouterVoyage, dupliquerVoyage, voyageVierge, renommerVoyage, supprimerVoyage, type BibliothequeVoyage, type FicheVoyage } from '../pj/voyage'; // liste et voyages
import { choisirAction, choisirDossier, confirmer, saisirTexte } from './dialogue'; // boîtes
import { byId, el } from './dom'; // éléments
import { ouvrirVoyage } from './feuilleVoyage'; // fiche en grand
import { showToast } from './toast'; // messages

const SOURCE = 'volet-voyage'; // qui écrit (pour la table)

// Branche la section « Voyage ».
export function initVoletVoyage(): void {
  const liste = byId('voyage-liste'); // zone de la liste
  const appliquer = (n: BibliothequeVoyage): void => { if (!remplacerVoyages(n, SOURCE)) showToast("Impossible d'enregistrer les voyages (stockage plein ?).", 'error'); dessiner(); }; // met à jour, sauvegarde, redessine
  const nouvelId = (): string => crypto.randomUUID(); // identifiant neuf
  const ouverts = new Set<string>(); // dossiers dépliés
  let courant: string | null = null; // dossier choisi (là où vont les nouveaux personnages et dossiers)
  const lieu = byId('voyage-lieu'); // « Dans : … »
  const pourChoix = (b: BibliothequeVoyage): Parameters<typeof choisirDossier>[1] => ({ version: 1, dossiers: b.dossiers, cartes: [] }); // la boîte « Déplacer vers… » lit la même forme que les cartes

  // Ouvre une fiche en grand ; chaque changement est enregistré dans la liste.
  const ouvrir = async (id: string): Promise<void> => {
    const f = bibliotheque().fiches.find((x) => x.id === id); // la fiche
    if (!f) return;
    await ouvrirVoyage({ fiche: f, enregistrer: (m: FicheVoyage) => { enregistrerVoyage(m, 'dialogue'); } }); // édition sur place
    dessiner(); // le nom a pu changer
  };
  const renommer = async (id: string): Promise<void> => {
    const f = bibliotheque().fiches.find((x) => x.id === id); // la fiche
    if (!f) return;
    const n = await saisirTexte('Renommer le voyage', f.nom); // nouveau nom
    if (n !== null) appliquer(renommerVoyage(bibliotheque(), id, n, Date.now())); // enregistre
  };
  const actions = async (id: string): Promise<void> => {
    const f = bibliotheque().fiches.find((x) => x.id === id); // la fiche
    if (!f) return;
    const a = await choisirAction(`Voyage « ${f.nom} »`, ['Ouvrir le voyage', 'Renommer', 'Dupliquer', 'Supprimer', 'Déplacer vers…']); // choix
    if (a === 0) await ouvrir(id);
    else if (a === 1) await renommer(id);
    else if (a === 2) { appliquer(dupliquerVoyage(bibliotheque(), id, nouvelId(), Date.now())); showToast('Voyage dupliqué.', 'ok'); }
    else if (a === 3 && (await confirmer('Supprimer le voyage ?', `« ${f.nom} » sera supprimé. C'est définitif.`, 'Supprimer'))) appliquer(supprimerVoyage(bibliotheque(), id)); // confirmé
    else if (a === 4) { const r = await choisirDossier(`Déplacer « ${f.nom} » vers…`, pourChoix(bibliotheque()), null); if (r) appliquer(deplacerFichePj(bibliotheque(), id, r.id)); } // déplacer
  };

  // Actions d'un dossier.
  const actionsDossier = async (id: string): Promise<void> => {
    const d = bibliotheque().dossiers.find((x) => x.id === id); if (!d) return; // le dossier
    const a = await choisirAction(`Dossier « ${d.nom} »`, ['Renommer', 'Déplacer vers…', 'Supprimer (le contenu remonte)']); // choix
    if (a === 0) { const n = await saisirTexte('Renommer le dossier', d.nom); if (n !== null) appliquer(renommerDossierPj(bibliotheque(), id, n)); }
    else if (a === 1) { const r = await choisirDossier(`Déplacer « ${d.nom} » vers…`, pourChoix(bibliotheque()), id); if (r) appliquer(deplacerDossierPj(bibliotheque(), id, r.id)); }
    else if (a === 2 && (await confirmer('Supprimer le dossier ?', `« ${d.nom} » sera supprimé ; ses voyages et sous-dossiers remontent d'un niveau, rien n'est perdu.`, 'Supprimer'))) {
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
        l.dataset.zone = 'voyage'; l.dataset.dossier = d.id; // cible de dépôt : ranger ici
        const nom = el('button', 'cartes-nom'); nom.type = 'button';
        const n = bib.fiches.filter((f) => f.dossier === d.id).length + bib.dossiers.filter((x) => x.parent === d.id).length; // contenu direct
        nom.textContent = `${ouvert ? '▾' : '▸'} 📁 ${d.nom} (${n})`; // texte sûr
        const aGlisseD = armerGlisser(nom, () => null, () => undefined, () => ({ zone: 'voyage', kind: 'dossier', id: d.id, nom: d.nom })); // glisser le dossier dans un autre
        nom.addEventListener('click', () => { if (aGlisseD()) return; if (ouverts.has(d.id)) ouverts.delete(d.id); else ouverts.add(d.id); courant = d.id; dessiner(); });
        l.append(nom, bouton(`Actions du dossier ${d.nom}`, '⋯', () => void actionsDossier(d.id))); liste.append(l);
        if (ouvert) remplir(d.id, niveau + 1);
      }
      for (const f of fichesDePj(bib, parent)) {
        const l = el('div', 'cartes-ligne'); l.style.paddingLeft = `${4 + niveau * 14}px`; // retrait
        const nom = el('button', 'cartes-nom pj-nom'); nom.type = 'button';
        nom.append(el('span', 'pj-titre', f.nom), el('span', 'pj-detail', [f.depart, f.destination].filter((x) => x).join(' → ')));
        const aGlisse = armerGlisser(l, () => ({ voyage: { voyageId: f.id }, nom: f.nom }), () => undefined, () => ({ zone: 'voyage', kind: 'voyage', id: f.id, nom: f.nom })); // glisser : sur la table (pose la fiche) ou dans un dossier
        nom.addEventListener('click', () => { if (!aGlisse()) void ouvrir(f.id); });
        const crayon = el('button', 'icon-btn cartes-plus', '✎'); crayon.type = 'button'; crayon.title = 'Renommer'; crayon.setAttribute('aria-label', `Renommer ${f.nom}`);
        crayon.addEventListener('click', (e) => { e.stopPropagation(); void renommer(f.id); });
        l.append(nom, crayon, bouton(`Actions de ${f.nom}`, '⋯', () => void actions(f.id))); liste.append(l);
      }
    };
    remplir(null, 0);
    if (bib.fiches.length === 0 && bib.dossiers.length === 0) liste.append(el('p', 'section-titre', 'Aucun voyage pour le moment.'));
  }

  // « Nouveau voyage » : un voyage vierge dans le dossier choisi, ouverte tout de suite (on la remplit à la main).
  byId('btn-voyage-nouveau').addEventListener('click', () => {
    const f = { ...voyageVierge(nouvelId(), 'Nouveau voyage', Date.now()), dossier: courant }; // voyage vide
    if (courant !== null) ouverts.add(courant); // montre le dossier où elle arrive
    appliquer(ajouterVoyage(bibliotheque(), f)); // rangée en tête
    void ouvrir(f.id); // montre la fiche
  });
  byId('btn-voyage-dossier').addEventListener('click', () => { // « Nouveau dossier » dans le dossier choisi
    void (async () => {
      const n = await saisirTexte('Nouveau dossier', ''); if (n === null) return; // annulé
      if (courant !== null) ouverts.add(courant);
      appliquer(ajouterDossierPj(bibliotheque(), nouvelId(), n, courant));
    })();
  });
  const racine = byId('btn-voyage-racine'); racine.dataset.zone = 'voyage'; racine.dataset.dossier = ''; racine.parentElement?.setAttribute('data-zone', 'voyage'); // la ligne « Dans : … (racine) » est la cible de la racine
  racine.addEventListener('click', () => { courant = null; dessiner(); });
  brancherRangeur('voyage', (r, cible) => { // glisser-déposer dans un dossier ou à la racine
    const avant = bibliotheque();
    const apres = r.kind === 'dossier' ? deplacerDossierPj(avant, r.id, cible) : deplacerFichePj(avant, r.id, cible);
    if (apres === avant) { showToast('Impossible de ranger ici (un dossier ne va pas dans lui-même).', 'error'); return; } // refusé
    if (cible !== null) ouverts.add(cible); // on montre où c'est allé
    appliquer(apres); showToast(`« ${r.nom} » rangé dans ${cheminPj(apres, cible)}.`, 'ok');
  });
  surChangementVoyages((source) => { if (source !== SOURCE) dessiner(); }); // la table ou la fiche en grand a changé un nom, un départ…
  dessiner(); // premier dessin
}
