// Section « PJ » du volet : les fiches de personnages, rangées par jeu. Premier sous-menu : L'Anneau Unique (liste, création, renommer, dupliquer, supprimer).
// Les données (src/pj/) sont pures ; ici, uniquement le DOM et le stockage.
import { loadJson, saveJson } from '../state/storage'; // stockage local
import { ajouterFiche, dupliquerFiche, nettoyerPj, remplacerFiche, renommerFiche, supprimerFiche, type BibliothequePj, type FicheAnneau } from '../pj/anneau'; // liste et fiches
import { culturePar } from '../pj/anneauDonnees'; // noms des cultures
import { ouvrirAssistant } from './assistantAnneau'; // création
import { choisirAction, confirmer, saisirTexte } from './dialogue'; // boîtes
import { byId, el } from './dom'; // éléments
import { ouvrirFiche } from './ficheAnneau'; // fiche en grand
import { showToast } from './toast'; // messages

const CLE = 'pj.anneau'; // clé de stockage (myrpgapp.pj.anneau)

// Branche le sous-menu « L'Anneau Unique ».
export function initVoletPj(): void {
  let bib: BibliothequePj = nettoyerPj(loadJson(CLE)); // fiches sauvegardées, nettoyées
  const liste = byId('pj-anneau-liste'); // zone de la liste
  const sauver = (): void => { if (!saveJson(CLE, bib)) showToast("Impossible d'enregistrer les personnages (stockage plein ?).", 'error'); }; // écrit
  const appliquer = (n: BibliothequePj): void => { bib = n; sauver(); dessiner(); }; // met à jour, sauvegarde, redessine
  const nouvelId = (): string => crypto.randomUUID(); // identifiant neuf

  // Ouvre une fiche en grand ; chaque changement est enregistré dans la liste.
  const ouvrir = async (id: string): Promise<void> => {
    const f = bib.fiches.find((x) => x.id === id); // la fiche
    if (!f) return;
    await ouvrirFiche({ fiche: f, enregistrer: (m: FicheAnneau) => { bib = remplacerFiche(bib, m); sauver(); } }); // édition sur place
    dessiner(); // le nom a pu changer
  };
  const renommer = async (id: string): Promise<void> => {
    const f = bib.fiches.find((x) => x.id === id); // la fiche
    if (!f) return;
    const n = await saisirTexte('Renommer le personnage', f.nom); // nouveau nom
    if (n !== null) appliquer(renommerFiche(bib, id, n, Date.now())); // enregistre
  };
  const actions = async (id: string): Promise<void> => {
    const f = bib.fiches.find((x) => x.id === id); // la fiche
    if (!f) return;
    const a = await choisirAction(`Personnage « ${f.nom} »`, ['Ouvrir la fiche', 'Renommer', 'Dupliquer', 'Supprimer']); // choix
    if (a === 0) await ouvrir(id);
    else if (a === 1) await renommer(id);
    else if (a === 2) { appliquer(dupliquerFiche(bib, id, nouvelId(), Date.now())); showToast('Personnage dupliqué.', 'ok'); }
    else if (a === 3 && (await confirmer('Supprimer le personnage ?', `« ${f.nom} » sera supprimé. C'est définitif.`, 'Supprimer'))) appliquer(supprimerFiche(bib, id)); // confirmé
  };

  // Dessine la liste.
  function dessiner(): void {
    liste.replaceChildren();
    for (const f of bib.fiches) {
      const l = el('div', 'cartes-ligne');
      const nom = el('button', 'cartes-nom pj-nom'); nom.type = 'button';
      nom.append(el('span', 'pj-titre', f.nom), el('span', 'pj-detail', [culturePar(f.culture)?.nom, f.vocation].filter((x) => x).join(' · ')));
      nom.addEventListener('click', () => void ouvrir(f.id));
      const crayon = el('button', 'icon-btn cartes-plus', '✎'); crayon.type = 'button'; crayon.title = 'Renommer'; crayon.setAttribute('aria-label', `Renommer ${f.nom}`);
      crayon.addEventListener('click', (e) => { e.stopPropagation(); void renommer(f.id); });
      const plus = el('button', 'icon-btn cartes-plus', '⋯'); plus.type = 'button'; plus.setAttribute('aria-label', `Actions de ${f.nom}`);
      plus.addEventListener('click', (e) => { e.stopPropagation(); void actions(f.id); });
      l.append(nom, crayon, plus); liste.append(l);
    }
    if (bib.fiches.length === 0) liste.append(el('p', 'section-titre', 'Aucun personnage pour le moment.'));
  }

  byId('btn-pj-anneau-nouveau').addEventListener('click', () => {
    void (async () => {
      const f = await ouvrirAssistant(nouvelId); // création pas à pas
      if (!f) return; // abandonné
      appliquer(ajouterFiche(bib, f)); // rangée en tête
      showToast(`« ${f.nom} » est créé.`, 'ok');
      await ouvrir(f.id); // montre la fiche
    })();
  });
  dessiner(); // premier dessin
}
