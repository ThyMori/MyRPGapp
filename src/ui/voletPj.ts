// Section « PJ » du volet : les fiches de personnages, rangées par jeu. Premier sous-menu : L'Anneau Unique (liste, création, renommer, dupliquer, supprimer).
// Les données (src/pj/) sont pures ; ici, uniquement le DOM et le stockage.
import { bibliotheque, enregistrerFiche, remplacerBibliotheque, surChangement } from '../state/pjAnneau'; // bibliothèque partagée avec la table
import { armerGlisser } from './pontCartes'; // glisser vers la table
import { ajouterFiche, dupliquerFiche, ficheVierge, renommerFiche, supprimerFiche, type BibliothequePj, type FicheAnneau } from '../pj/anneau'; // liste et fiches
import { choisirAction, confirmer, saisirTexte } from './dialogue'; // boîtes
import { byId, el } from './dom'; // éléments
import { ouvrirFiche } from './ficheAnneau'; // fiche en grand
import { showToast } from './toast'; // messages

const SOURCE = 'volet'; // qui écrit (pour la table)

// Branche le sous-menu « L'Anneau Unique ».
export function initVoletPj(): void {
  const liste = byId('pj-anneau-liste'); // zone de la liste
  const appliquer = (n: BibliothequePj): void => { if (!remplacerBibliotheque(n, SOURCE)) showToast("Impossible d'enregistrer les personnages (stockage plein ?).", 'error'); dessiner(); }; // met à jour, sauvegarde, redessine
  const nouvelId = (): string => crypto.randomUUID(); // identifiant neuf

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
    const a = await choisirAction(`Personnage « ${f.nom} »`, ['Ouvrir la fiche', 'Renommer', 'Dupliquer', 'Supprimer']); // choix
    if (a === 0) await ouvrir(id);
    else if (a === 1) await renommer(id);
    else if (a === 2) { appliquer(dupliquerFiche(bibliotheque(), id, nouvelId(), Date.now())); showToast('Personnage dupliqué.', 'ok'); }
    else if (a === 3 && (await confirmer('Supprimer le personnage ?', `« ${f.nom} » sera supprimé. C'est définitif.`, 'Supprimer'))) appliquer(supprimerFiche(bibliotheque(), id)); // confirmé
  };

  // Dessine la liste.
  function dessiner(): void {
    liste.replaceChildren();
    for (const f of bibliotheque().fiches) {
      const l = el('div', 'cartes-ligne');
      const nom = el('button', 'cartes-nom pj-nom'); nom.type = 'button';
      nom.append(el('span', 'pj-titre', f.nom), el('span', 'pj-detail', [f.culture, f.vocation].filter((x) => x).join(' · ')));
      const aGlisse = armerGlisser(l, () => ({ fiche: { jeu: 'anneau', persoId: f.id }, nom: f.nom }), () => undefined); // glisser la ligne vers la table : pose la fiche
      nom.addEventListener('click', () => { if (!aGlisse()) void ouvrir(f.id); });
      const crayon = el('button', 'icon-btn cartes-plus', '✎'); crayon.type = 'button'; crayon.title = 'Renommer'; crayon.setAttribute('aria-label', `Renommer ${f.nom}`);
      crayon.addEventListener('click', (e) => { e.stopPropagation(); void renommer(f.id); });
      const plus = el('button', 'icon-btn cartes-plus', '⋯'); plus.type = 'button'; plus.setAttribute('aria-label', `Actions de ${f.nom}`);
      plus.addEventListener('click', (e) => { e.stopPropagation(); void actions(f.id); });
      l.append(nom, crayon, plus); liste.append(l);
    }
    if (bibliotheque().fiches.length === 0) liste.append(el('p', 'section-titre', 'Aucun personnage pour le moment.'));
  }

  // « Nouveau personnage » : une fiche vierge, ouverte tout de suite (on la remplit à la main).
  byId('btn-pj-anneau-nouveau').addEventListener('click', () => {
    const f = ficheVierge(nouvelId(), 'Nouveau personnage', Date.now()); // fiche vide
    appliquer(ajouterFiche(bibliotheque(), f)); // rangée en tête
    void ouvrir(f.id); // montre la fiche
  });
  surChangement((source) => { if (source !== SOURCE) dessiner(); }); // la table ou la fiche en grand a changé un nom, une culture…
  dessiner(); // premier dessin
}
