// Section « Cartes » du volet : arbre de dossiers et de cartes (images ou pages de PDF), avec création, renommage, déplacement, suppression.
// Les données (src/table/cartes.ts) sont pures ; ici, uniquement le DOM, le stockage et l'import des fichiers.
import { loadJson, saveJson } from '../state/storage'; // stockage local (la liste)
import { ouvrirBanque } from '../state/images'; // banque d'images (IndexedDB)
import { estImageSure, type BanqueImages } from '../table/images'; // contrôle des images
import { estPdf } from '../table/pdf'; // reconnaissance des PDF
import {
  MINI, ajouterCarte, ajouterDossier, cartesDe, chemin, deplacerCarte, deplacerDossier, dossiersDe, nettoyerBibliotheque, nomSansExtension,
  renommerCarte, renommerDossier, reglerGrilleCarte, supprimerCarte, supprimerDossier, type Bibliotheque,
} from '../table/cartes'; // bibliothèque
import { byId } from './dom'; // recherche d'élément
import { choisirAction, choisirDossier, choisirPages, confirmer, saisirTexte } from './dialogue'; // boîtes
import { ouvrirVisionneuse } from './visionneuseCarte'; // vue en grand
import { miniature, reduireImage } from './imageReduite'; // réduction des images
import { ouvrirPdf, pagePdfEnFichier } from './pdfCarte'; // lecture des PDF
import { showToast } from './toast'; // messages
import { armerGlisser, brancherRangeur, brancherOuvreurCarte, signalerGrille, signalerImagesEffacees } from './pontCartes'; // glisser vers la table ou dans un dossier

const CLE = 'cartes'; // clé de stockage (la liste ; les images sont dans IndexedDB)

// Un identifiant neuf.
function nouvelId(): string {
  return crypto.randomUUID(); // unique
}

// Branche la section « Cartes ».
export function initVoletCartes(): void {
  let bib: Bibliotheque = nettoyerBibliotheque(loadJson(CLE)); // bibliothèque sauvegardée, nettoyée
  const ouverts = new Set<string>(); // dossiers dépliés
  let courant: string | null = null; // dossier sélectionné (null = racine) : là où vont les nouveautés
  let banque: BanqueImages | undefined; // banque d'images, ouverte au premier besoin
  let avertiMemoire = false; // a-t-on déjà prévenu que les images ne sont pas durables ?
  const arbre = byId('cartes-arbre'); // zone de l'arbre
  const lieu = byId('cartes-lieu'); // « Dans : … »
  const champFichier = byId<HTMLInputElement>('cartes-fichier'); // sélecteur de fichiers

  // La banque (ouverte une seule fois).
  const obtenirBanque = async (): Promise<BanqueImages> => {
    banque ??= await ouvrirBanque(); // ouverture
    if (!banque.durable && !avertiMemoire) { avertiMemoire = true; showToast("Le stockage d'images est indisponible ici : les cartes seront perdues à la fermeture.", 'error'); } // prévient une fois
    return banque; // prête
  };
  // Sauvegarde la liste.
  const sauver = (): void => { if (!saveJson(CLE, bib)) showToast("Impossible d'enregistrer la liste des cartes (stockage plein ?).", 'error'); }; // écrit
  // Applique une nouvelle bibliothèque, sauvegarde et redessine.
  const appliquer = (n: Bibliotheque): void => { bib = n; sauver(); dessiner(); }; // mise à jour
  // Efface des images de la banque.
  const effacer = async (ids: string[]): Promise<void> => { if (ids.length === 0) return; signalerImagesEffacees(ids); const b = await obtenirBanque(); for (const id of ids) await b.supprimer(id); }; // effacement

  // Un petit bouton « ⋯ » d'actions.
  const boutonActions = (libelle: string, clic: () => void): HTMLButtonElement => {
    const b = document.createElement('button'); // bouton
    b.type = 'button'; // pas d'envoi
    b.className = 'icon-btn cartes-plus'; // style
    b.textContent = '⋯'; // symbole
    b.setAttribute('aria-label', libelle); // nom pour les lecteurs d'écran
    b.addEventListener('click', (e) => { e.stopPropagation(); clic(); }); // pas de clic sur la ligne
    return b; // bouton
  };

  // Actions d'un dossier.
  const actionsDossier = async (id: string): Promise<void> => {
    const d = bib.dossiers.find((x) => x.id === id); // le dossier
    if (!d) return; // disparu
    const a = await choisirAction(`Dossier « ${d.nom} »`, ['Renommer', 'Déplacer vers…', 'Supprimer (avec son contenu)']); // choix
    if (a === 0) { const n = await saisirTexte('Renommer le dossier', d.nom); if (n !== null) appliquer(renommerDossier(bib, id, n)); } // renommer
    else if (a === 1) { const r = await choisirDossier(`Déplacer « ${d.nom} » vers…`, bib, id); if (r) appliquer(deplacerDossier(bib, id, r.id)); } // déplacer
    else if (a === 2) { // supprimer
      if (!(await confirmer('Supprimer le dossier ?', `« ${d.nom} », ses sous-dossiers et toutes leurs cartes seront supprimés. C'est définitif.`, 'Supprimer'))) return; // annulé
      const r = supprimerDossier(bib, id); // calcul
      if (courant !== null && !r.bib.dossiers.some((x) => x.id === courant)) courant = null; // le dossier choisi n'existe plus
      appliquer(r.bib); // applique
      await effacer(r.images); // images
    }
  };
  // Actions d'une carte.
  const actionsCarte = async (id: string): Promise<void> => {
    const c = bib.cartes.find((x) => x.id === id); // la carte
    if (!c) return; // disparue
    const a = await choisirAction(`Carte « ${c.nom} »`, ['Ouvrir', 'Renommer', 'Déplacer vers…', 'Supprimer']); // choix
    if (a === 0) await ouvrirCarte(id); // ouvrir
    else if (a === 1) await renommerCarteUI(id); // renommer
    else if (a === 2) { const r = await choisirDossier(`Déplacer « ${c.nom} » vers…`, bib, null); if (r) appliquer(deplacerCarte(bib, id, r.id)); } // déplacer
    else if (a === 3) { // supprimer
      if (!(await confirmer('Supprimer la carte ?', `« ${c.nom} » sera supprimée. C'est définitif.`, 'Supprimer'))) return; // annulé
      const r = supprimerCarte(bib, id); // calcul
      appliquer(r.bib); // applique
      await effacer(r.images); // image
    }
  };
  // Renomme une carte (boîte de saisie).
  const renommerCarteUI = async (id: string): Promise<void> => {
    const c = bib.cartes.find((x) => x.id === id); // la carte
    if (!c) return; // disparue
    const n = await saisirTexte('Renommer la carte', c.nom); // nouveau nom
    if (n !== null) appliquer(renommerCarte(bib, id, n)); // enregistre
  };
  // Ouvre une carte en grand.
  const ouvrirCarte = async (id: string): Promise<boolean> => {
    const c = bib.cartes.find((x) => x.id === id); // la carte
    if (!c) return false; // disparue
    const img = await (await obtenirBanque()).lire(c.imageId); // l'image
    if (!estImageSure(img)) { showToast("L'image de cette carte est introuvable (perdue ?).", 'error'); return true; } // absente
    await ouvrirVisionneuse({
      nom: c.nom, image: img, w: c.w, h: c.h, grille: c.grille, // la carte
      renommer: (n) => { const avant = bib.cartes.find((x) => x.id === id)?.nom ?? c.nom; appliquer(renommerCarte(bib, id, n)); return bib.cartes.find((x) => x.id === id)?.nom ?? avant; }, // renommage depuis le titre
      enregistrerGrille: (g) => { bib = reglerGrilleCarte(bib, id, g); sauver(); signalerGrille(id, g); }, // grille enregistrée (la liste n'a pas besoin d'être redessinée)
    }); // vue en grand : zoom, hexagones, nom modifiable
    return true; // ouverte
  };
  brancherOuvreurCarte(ouvrirCarte); // la table (menu radial › Éditer) ouvre la même vue

  // Dessine l'arbre (récursif).
  function dessiner(): void {
    arbre.replaceChildren(); // vide
    lieu.textContent = `Dans : ${chemin(bib, courant)}`; // où vont les nouveautés
    const remplir = (parent: string | null, conteneur: HTMLElement, niveau: number): void => {
      for (const d of dossiersDe(bib, parent)) {
        const ouvert = ouverts.has(d.id); // déplié ?
        const ligne = document.createElement('div'); // ligne du dossier
        ligne.className = 'cartes-ligne cartes-dossier' + (courant === d.id ? ' choisi' : ''); // style
        ligne.style.paddingLeft = `${4 + niveau * 14}px`; // retrait
        ligne.dataset.zone = 'cartes'; ligne.dataset.dossier = d.id; // cible de dépôt : ranger ici
        const nom = document.createElement('button'); // nom cliquable : sélectionne et plie/déplie
        nom.type = 'button'; // pas d'envoi
        nom.className = 'cartes-nom'; // style
        const n = bib.cartes.filter((c) => c.dossier === d.id).length + bib.dossiers.filter((x) => x.parent === d.id).length; // contenu direct
        nom.textContent = `${ouvert ? '▾' : '▸'} 📁 ${d.nom} (${n})`; // texte (jamais de HTML)
        const aGlisseD = armerGlisser(nom, () => null, () => undefined, () => ({ zone: 'cartes', kind: 'dossier', id: d.id, nom: d.nom })); // glisser le dossier dans un autre
        nom.addEventListener('click', () => { if (aGlisseD()) return; if (ouverts.has(d.id)) ouverts.delete(d.id); else ouverts.add(d.id); courant = d.id; dessiner(); }); // bascule et sélectionne
        ligne.append(nom, boutonActions(`Actions du dossier ${d.nom}`, () => void actionsDossier(d.id))); // ligne
        conteneur.append(ligne); // ajoute
        if (ouvert) remplir(d.id, conteneur, niveau + 1); // contenu
      }
      for (const c of cartesDe(bib, parent)) {
        const ligne = document.createElement('div'); // ligne de la carte
        ligne.className = 'cartes-ligne cartes-carte'; // style
        ligne.style.paddingLeft = `${4 + niveau * 14}px`; // retrait
        const nom = document.createElement('button'); // nom cliquable : ouvre
        nom.type = 'button'; // pas d'envoi
        nom.className = 'cartes-nom'; // style
        const mini = document.createElement('span'); // miniature
        mini.className = 'cartes-mini'; // style
        nom.append(mini, document.createTextNode(c.nom)); // miniature + nom (texte)
        let mini64: string | undefined; // miniature chargée (sert d'aperçu pendant le glisser)
        const aGlisse = armerGlisser(nom, () => { const x = bib.cartes.find((e) => e.id === c.id) ?? c; return { carteId: x.id, imageId: x.imageId, nom: x.nom, w: x.w, h: x.h, grille: x.grille }; }, () => mini64, () => ({ zone: 'cartes', kind: 'carte', id: c.id, nom: c.nom })); // glisser la carte vers la table
        nom.addEventListener('click', () => { if (!aGlisse()) void ouvrirCarte(c.id); }); // ouvre en grand (sauf après un glisser)
        const crayon = document.createElement('button'); // bouton « renommer » toujours visible
        crayon.type = 'button'; // pas d'envoi
        crayon.className = 'icon-btn cartes-plus'; // style
        crayon.textContent = '✎'; // symbole
        crayon.title = 'Renommer la carte'; // aide
        crayon.setAttribute('aria-label', `Renommer la carte ${c.nom}`); // nom pour les lecteurs d'écran
        crayon.addEventListener('click', (e) => { e.stopPropagation(); void renommerCarteUI(c.id); }); // renomme
        ligne.append(nom, crayon, boutonActions(`Actions de la carte ${c.nom}`, () => void actionsCarte(c.id))); // ligne
        conteneur.append(ligne); // ajoute
        void obtenirBanque().then((b) => b.lire(c.imageId + MINI)).then((m) => { if (estImageSure(m)) { mini.style.backgroundImage = `url(${m})`; mini64 = m; } }); // miniature chargée à part
      }
    };
    remplir(null, arbre, 0); // tout l'arbre
    if (bib.dossiers.length === 0 && bib.cartes.length === 0) { // rien encore
      const p = document.createElement('p'); // indication
      p.className = 'section-titre'; // style
      p.textContent = 'Aucune carte pour le moment. Importe une image ou un PDF.'; // texte
      arbre.append(p); // ajoute
    }
  }

  // Importe un fichier (image ou PDF) dans le dossier choisi.
  const importer = async (f: File): Promise<number> => {
    const b = await obtenirBanque(); // banque
    const ajoutes: { nom: string; fichier: File; source: 'image' | 'pdf' }[] = []; // cartes à créer
    if (estPdf(f)) {
      const pdf = await ouvrirPdf(f); // lecture du PDF
      try {
        const pages = await choisirPages(f.name, pdf.pages); // quelles pages ?
        if (!pages) return 0; // annulé
        for (const n of pages) ajoutes.push({ nom: pages.length === 1 && pdf.pages === 1 ? nomSansExtension(f.name) : `${nomSansExtension(f.name)} p. ${n}`, fichier: await pagePdfEnFichier(pdf, n, `p${n}.png`), source: 'pdf' }); // une carte par page
      } finally { pdf.fermer(); } // libère
    } else ajoutes.push({ nom: nomSansExtension(f.name), fichier: f, source: 'image' }); // une image
    let faites = 0; // cartes créées
    for (const a of ajoutes) {
      const r = await reduireImage(a.fichier); // réduit (erreur claire si illisible)
      const imageId = nouvelId(); // identifiant de l'image
      if (!(await b.ecrire(imageId, r.data))) throw new Error("Le stockage de l'appareil est plein : la carte n'a pas été gardée."); // refus
      try { await b.ecrire(imageId + MINI, await miniature(r.data)); } catch { /* sans miniature, la carte reste utilisable */ } // miniature
      bib = ajouterCarte(bib, { id: nouvelId(), nom: a.nom, dossier: courant, imageId, w: r.w, h: r.h, source: a.source }); // ajoute
      faites++; // compte
    }
    return faites; // nombre
  };

  // Bouton « Importer » : ouvre le sélecteur de fichiers.
  byId('btn-cartes-importer').addEventListener('click', () => champFichier.click());
  champFichier.addEventListener('change', () => {
    const fichiers = [...(champFichier.files ?? [])]; // fichiers choisis
    champFichier.value = ''; // permet de rechoisir le même
    void (async () => {
      let total = 0; // cartes créées
      for (const f of fichiers) {
        try { total += await importer(f); } // un fichier
        catch (e) { showToast(`« ${f.name} » : ${e instanceof Error ? e.message : 'import impossible.'}`, 'error'); } // erreur claire
      }
      sauver(); // liste
      if (courant !== null) ouverts.add(courant); // montre le dossier où c'est arrivé
      dessiner(); // redessine
      if (total > 0) showToast(total === 1 ? 'Carte ajoutée.' : `${total} cartes ajoutées.`, 'ok'); // résultat
    })();
  });
  // Bouton « Nouveau dossier » : dans le dossier choisi.
  byId('btn-cartes-dossier').addEventListener('click', () => {
    void (async () => {
      const n = await saisirTexte('Nouveau dossier', ''); // nom
      if (n === null) return; // annulé
      if (courant !== null) ouverts.add(courant); // dépli du parent
      appliquer(ajouterDossier(bib, nouvelId(), n, courant)); // crée
    })();
  });
  // Rangement par glisser-déposer : une carte ou un dossier lâché sur un dossier (ou sur « racine »).
  const racine = byId('btn-cartes-racine'); racine.dataset.zone = 'cartes'; racine.dataset.dossier = ''; byId('cartes-lieu').parentElement?.setAttribute('data-zone', 'cartes'); // la ligne « Dans : … (racine) » est la cible de la racine
  brancherRangeur('cartes', (r, cible) => {
    const avant = bib; // pour savoir si ça a marché
    bib = r.kind === 'dossier' ? deplacerDossier(bib, r.id, cible) : deplacerCarte(bib, r.id, cible); // rangé
    if (bib === avant) { showToast('Impossible de ranger ici (un dossier ne va pas dans lui-même).', 'error'); return; } // refusé
    if (cible !== null) ouverts.add(cible); // on montre où c'est allé
    sauver(); dessiner(); showToast(`« ${r.nom} » rangé dans ${chemin(bib, cible)}.`, 'ok'); // enregistré
  });
  // « Racine » : revient à la racine pour les nouveautés.
  byId('btn-cartes-racine').addEventListener('click', () => { courant = null; dessiner(); });
  dessiner(); // premier dessin
}
