// Écran « Table de jeu » : un canevas infini où l'on pose des notes collantes (phase 1) et des cartes avec des pins (phase 2).
// Glisser le fond déplace la vue, la molette ou le pincement zooment. Tout est gardé sur l'appareil (les tables dans le stockage
// local, les images des cartes dans IndexedDB) ; une table s'exporte et s'importe en fichier JSON, images comprises.
// La logique (vue, objets, cartes, remise en ordre, fichier) est dans src/table/ ; ici il n'y a que le dessin et les gestes.
import { loadCourante, loadTables, saveCourante, saveTables } from '../state/table'; // mémoire locale
import { COULEURS, ENCRES, MAX_CARTES, MAX_NOM_PIN, PIN_COULEURS, nouvelId, type Carte, type CouleurNote, type FicheTable, type PieceTable, type CouleurPin, type ObjetTable, type Pin, type TableJeu, type Vue } from '../table/model'; // modèle
import { cheminHexagones, echelleTexte, grilleDefaut, largeurKm, reglerGrille, TAILLE_GRILLE_MAX, TAILLE_GRILLE_MIN } from '../table/grille'; // grille d'hexagones et échelle
import { DELAI_APPUI_LONG, aBouge } from '../table/radial'; // appui long
import { fermerRadial, ouvrirRadial, radialOuvert, type EntreeRadial } from '../ui/menuRadial'; // menu radial
import { ajouterPin, carteDe, creerCarte, modifierPin, placerPin, renommerCarte, retirerPin } from '../table/cartes'; // cartes et pins
import { imagesDe, imagesLibres, type BanqueImages } from '../table/images'; // images des cartes
import { ouvrirBanque } from '../state/images'; // banque d'images (IndexedDB)
import { reduireImage } from '../ui/imageReduite'; // réduction des images
import { estPdf, pageChoisie } from '../table/pdf'; // reconnaissance des PDF et numéro de page
import { ouvrirPdf, pagePdfEnFichier } from '../ui/pdfCarte'; // lecture des PDF (pdf.js, chargé à la demande)
import { openDialog } from '../ui/dialogs'; // fenêtres
import { creerNote, deplacer, dupliquerObjet, ecrire, mettreDevant, ordreDeDessin, recolorer, redimensionner, retirer } from '../table/objets'; // objets
import { exporterTable, importerTable, nomDeFichier } from '../table/fichier'; // fichier
import { ajouterTable, dupliquerTable, renommerTable, supprimerTable } from '../table/tables'; // liste des tables
import { initOutilDes } from '../ui/outilDes'; // dés de la barre d'outils
import { initLanceurDes } from '../ui/lanceurDes'; // choix des dés
import { initPlateauDes } from '../ui/plateauDes'; // plateau de dés et journal
import { borner, cadrer, centrerSur, deplacer as glisser, facteurMolette, pasDeGrille, pincer, toutVoir, versCanevas, zoomerAutour, type Pt } from '../table/vue'; // vue
import { FONDS, fondDe, tailleFond } from '../table/fond'; // fonds de la table
import { byId } from '../ui/dom'; // éléments
import { onScreenShown, showScreen } from '../ui/nav'; // navigation
import { brpListe, brpOuvrir, brpPhotocopier, brpRetirerCopie } from './brp'; // fiches BRP
import { characterListe, characterOuvrir, characterPhotocopier, characterRetirerCopie } from './characters'; // fiches de l'écran Personnages
import { actualiserFiches, creerFiche, ficheDeja, toutesLesEntrees, type EntreeFiche } from '../table/fiches'; // fiches posées sur la table
import { carnetOuvrir, carnetsListe } from './lonelog'; // carnets
import { oracleOuvrir, oraclesListe } from './oracles'; // oracles
import { actualiserPieces, creerPiece, entreeCarnet, entreeOracle, pieceDeja, type EntreePiece } from '../table/pieces'; // pages du classeur posées sur la table
import { showToast } from '../ui/toast'; // messages
import { estDoubleToucher, type Appui } from '../table/doubleToucher'; // double toucher
import { encreAllumee, annulerEncre, choisirCouleur, choisirOutil, couleurEncre, fabriquerEncre, reglerStyletCartes, styletSurCartes, initEncre, oublierHistorique, redessinerEncre, toutEffacer } from '../ui/encreTable'; // encre (stylet)
import { creerEcriture, traitsDe } from '../table/encre'; // encre : logique
import { creerPion, etiquetteSure, initiale, modifierPion, prochainNumero, tailleApresTirage } from '../table/pions'; // pions
import { PION_COULEURS, PION_FORMES, type CouleurPion, type FormePion, type Pion } from '../table/model'; // types des pions

let tables: TableJeu[] = []; // toutes les tables
let table: TableJeu; // table ouverte
let selection: string | null = null; // identifiant de l'objet sélectionné
let vuesEl = new Map<string, HTMLElement>(); // éléments dessinés, par identifiant d'objet
let minuteurSauvegarde: number | undefined; // sauvegarde différée
let alerteStockage = false; // le message « stockage plein » a déjà été montré
let banquePrete: Promise<BanqueImages> = ouvrirBanque(); // banque d'images (s'ouvre au chargement)
let banqueAvertie = false; // le message « images non durables » a déjà été montré
const imagesLues = new Map<string, Promise<string | undefined>>(); // images déjà demandées à la banque, par identifiant
let deplacementArme: string | null = null; // objet qu'on a choisi de déplacer dans le menu radial : le prochain glisser sur lui le déplace
let appuiLong: { pointeur: number; x: number; y: number; id: string; pinId?: string; ouvert: boolean; bouge: boolean; minuteur: number } | null = null; // appui long en cours (ou menu ouvert par lui)
let grilleOuverte: string | null = null; // carte dont le panneau de la grille est ouvert
let pinSel: { carteId: string; pinId: string } | null = null; // pin ouvert dans le panneau
const PIN_LIBELLE: Record<CouleurPin, string> = { rouge: 'Rouge', bleu: 'Bleu', vert: 'Vert', jaune: 'Jaune', violet: 'Violet', noir: 'Noir' }; // noms lisibles
const COULEUR_LIBELLE: Record<CouleurNote, string> = { jaune: 'Jaune', rose: 'Rose', vert: 'Vert', bleu: 'Bleu', orange: 'Orange', blanc: 'Blanc' }; // noms lisibles

// Crée un élément (texte toujours en textContent, jamais d'innerHTML).
function el<K extends keyof HTMLElementTagNameMap>(tag: K, classe?: string, texte?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag); // nouvel élément
  if (classe) e.className = classe; // classe CSS
  if (texte !== undefined) e.textContent = texte; // texte sûr
  return e;
}

// ───────────── Sauvegarde ─────────────

// Enregistre tout de suite (la table ouverte et la liste).
function sauverMaintenant(): void {
  window.clearTimeout(minuteurSauvegarde); // plus rien en attente
  minuteurSauvegarde = undefined; // libre
  table.modifieLe = Date.now(); // date de modification
  const ok = saveTables(tables) && saveCourante(table.id); // écrit
  if (!ok && !alerteStockage) { alerteStockage = true; showToast("Stockage de l'appareil plein ou bloqué : la table n'est pas enregistrée. Exporte-la.", 'error'); } // prévient une fois
}

// Enregistre dans une demi-seconde (regroupe les frappes et les gestes).
function sauver(): void {
  if (minuteurSauvegarde !== undefined) return; // déjà prévu
  minuteurSauvegarde = window.setTimeout(sauverMaintenant, 500); // différé
}

// ───────────── Dessin ─────────────

// Dimensions de la surface (0 tant que l'écran est caché).
function taille(): { w: number; h: number } {
  const s = byId('tb-surface'); // surface
  return { w: s.clientWidth, h: s.clientHeight }; // largeur et hauteur
}

// Applique la vue : déplacement et échelle du canevas, grille de fond, pourcentage.
function appliquerVue(): void {
  const v = table.vue; // vue courante
  const s = byId('tb-surface'); // surface
  byId('tb-monde').style.transform = `translate(${v.tx}px, ${v.ty}px) scale(${v.zoom})`; // transformation du canevas
  const pas = pasDeGrille(v.zoom); // pas de la grille
  s.style.setProperty('--tb-pas', `${pas}px`); // taille des carreaux
  s.style.setProperty('--tb-x', `${v.tx}px`); // décalage horizontal de la grille
  s.style.setProperty('--tb-y', `${v.ty}px`); // décalage vertical
  byId('tb-monde').style.setProperty('--tb-inv', String(Math.min(10, Math.max(0.25, 1 / v.zoom)))); // les pins gardent une taille lisible à l'écran
  const fond = fondDe(table.fond); // fond choisi
  s.dataset.fond = fond.fichier ? 'texture' : 'aucun'; // texture ou grille de repère
  s.dataset.peau = fond.id === 'bureau' ? 'bureau' : ''; // le bureau en bois habille aussi les objets (parchemin) et les outils (boutons dorés)
  if (fond.fichier) { s.style.setProperty('--tb-fond', `url(${import.meta.env.BASE_URL}table/${fond.fichier})`); s.style.setProperty('--tb-fond-taille', `${tailleFond(v.zoom)}px`); } // texture qui suit la vue
  byId('tb-zoom').textContent = `${Math.round(v.zoom * 100)} %`; // pourcentage
}

// Place un objet à l'écran d'après son état.
function placer(e: HTMLElement, o: ObjetTable): void {
  e.style.left = `${o.x}px`; // abscisse
  e.style.top = `${o.y}px`; // ordonnée
  e.style.width = `${o.w}px`; // largeur
  e.style.height = `${o.h}px`; // hauteur
  e.style.zIndex = String(Math.round(o.z)); // empilement
}

// Retrouve l'objet d'un identifiant.
function objet(id: string): ObjetTable | undefined {
  return table.objets.find((o) => o.id === id); // trouvé ou non
}

// Lit une image de la banque (une seule fois par identifiant ; une image absente sera redemandée la prochaine fois).
function chargerImage(id: string): Promise<string | undefined> {
  if (!id) return Promise.resolve(undefined); // carte sans image
  let p = imagesLues.get(id); // déjà demandée ?
  if (!p) {
    p = banquePrete.then((b) => b.lire(id)); // lecture
    imagesLues.set(id, p); // retenue
    void p.then((d) => { if (d === undefined) imagesLues.delete(id); }); // absente : on pourra réessayer
  }
  return p;
}

// Fabrique l'élément d'un pin : tête colorée dont la pointe désigne le point, et son nom.
function fabriquerPin(p: Pin): HTMLElement {
  const e = el('div', 'tb-pin'); // pin
  e.dataset.pin = p.id; // identifiant
  e.dataset.couleur = p.couleur; // couleur
  e.style.left = `${p.x * 100}%`; // place relative à l'image
  e.style.top = `${p.y * 100}%`; // idem
  e.title = p.note; // la note s'affiche au survol
  e.append(el('div', 'tb-pin-tete'), el('div', 'tb-pin-nom', p.nom)); // tête et nom
  return e;
}

// Fabrique la grille d'hexagones d'une carte (un dessin SVG sans interaction) et la mention de son échelle ; rien si la grille est éteinte.
function fabriquerGrille(o: Carte): HTMLElement[] | null {
  if (!o.grille?.actif) return null; // pas de grille
  const ns = 'http://www.w3.org/2000/svg'; // espace de noms du SVG
  const svg = document.createElementNS(ns, 'svg'); // dessin
  svg.setAttribute('class', 'tb-grille'); // classe
  svg.setAttribute('viewBox', `0 0 1 ${1 / o.ratio}`); // unités : largeur de la carte = 1
  svg.setAttribute('preserveAspectRatio', 'none'); // épouse la carte
  svg.setAttribute('aria-hidden', 'true'); // décoratif
  const chemin = document.createElementNS(ns, 'path'); // tous les hexagones d'un seul tracé
  chemin.setAttribute('d', cheminHexagones(o.ratio, o.grille)); // tracé
  svg.append(chemin); // dans le dessin
  const echelle = el('div', 'tb-echelle', echelleTexte(o.grille)); // mention « 1 hexagone = … »
  return [svg as unknown as HTMLElement, echelle]; // les deux éléments
}

// Redessine la grille d'une carte (sans toucher aux pins ni à l'image).
function redessinerGrille(carteId: string): void {
  const c = carteDe(table.objets, carteId); // carte
  const zone = vuesEl.get(carteId)?.querySelector<HTMLElement>('.tb-carte-img'); // sa zone
  if (!c || !zone) return; // pas affichée
  zone.querySelectorAll('.tb-grille, .tb-echelle').forEach((x) => x.remove()); // retire l'ancienne
  const g = fabriquerGrille(c); // nouvelle
  if (g) zone.querySelector('img')?.after(...g) ?? zone.prepend(...g); // juste après l'image, sous les pins
}

// L'élément d'un pin, retrouvé dans sa carte.
function elementPin(carteId: string, pinId: string): HTMLElement | undefined {
  const pins = vuesEl.get(carteId)?.querySelectorAll<HTMLElement>('.tb-pin'); // pins de la carte
  return pins ? Array.from(pins).find((x) => x.dataset.pin === pinId) : undefined; // le bon
}

// Remplit l'élément d'une carte : image (lue dans la banque), pins.
function remplirCarte(e: HTMLElement, o: Carte): void {
  e.classList.add('tb-carte'); // carte
  const tete = e.querySelector('.tb-tete'); // poignée : elle porte le nom
  if (tete) tete.textContent = o.nom || 'Carte'; // nom
  const zone = el('div', 'tb-carte-img'); // zone de l'image : les pins y sont placés en pourcentage
  const img = el('img'); // image
  img.alt = o.nom || 'Carte'; // accessibilité
  img.draggable = false; // pas de glisser-déposer natif
  zone.append(img); // image
  const g = fabriquerGrille(o); // grille d'hexagones
  if (g) zone.append(...g); // grille et échelle sous les pins
  const encre = fabriquerEncre(o); // encre écrite sur la carte
  if (encre) zone.append(encre); // sous les pins
  for (const p of o.pins) zone.append(fabriquerPin(p)); // pins
  void chargerImage(o.imageId).then((d) => {
    if (d) img.src = d; // image trouvée
    else { zone.classList.add('tb-carte-absente'); img.remove(); zone.prepend(el('p', 'tb-carte-manque', "Image absente : elle n'est pas sur cet appareil (table importée sans ses images ?). Les pins sont gardés.")); } // image perdue
  });
  e.append(zone, el('div', 'tb-coin')); // image et coin de redimensionnement
}

// Ouvre la fiche complète d'un personnage posé sur la table (Retour ramène à la table).
function ouvrirFiche(o: FicheTable): void {
  if (o.jeu === 'brp') {
    const c = brpListe().find((x) => x.id === o.persoId); // la fiche BRP
    if (!c) { showToast('Cette fiche n\'existe plus : tu peux retirer la carte de la table.', 'error'); return; } // supprimée
    brpOuvrir(c); // l'ouvre dans l'éditeur
    showScreen('fiche', 'table'); // affiche
  } else {
    if (!characterOuvrir(o.persoId)) { showToast('Cette fiche n\'existe plus : tu peux retirer la carte de la table.', 'error'); return; } // supprimée
    showScreen('characters', 'table'); // affiche
  }
}

// Zoome DANS un objet : la vue le cadre pour qu'il remplisse la table (lecture et édition à une échelle confortable).
let vueAvantZoom: Vue | null = null; // vue d'avant le dernier zoom dans un objet (pour y revenir)
let objetZoome: string | null = null; // objet actuellement cadré
function zoomerDans(id: string): void {
  const o = objet(id); // l'objet
  const { w, h } = taille(); // fenêtre
  if (!o || w <= 0) return; // rien à cadrer
  const m = byId('tb-monde'); // canevas
  m.classList.add('tb-anim'); // glissement doux de la vue
  window.setTimeout(() => m.classList.remove('tb-anim'), 350); // puis on le retire (le déplacement au doigt ne doit pas traîner)
  const cadre = cadrer(o, w, h); // vue cadrée
  const dejaCadre = objetZoome === id && vueAvantZoom !== null && Math.abs(table.vue.zoom - cadre.zoom) < 0.02 * cadre.zoom && Math.abs(table.vue.tx - cadre.tx) < 4 && Math.abs(table.vue.ty - cadre.ty) < 4; // on y est déjà
  if (dejaCadre && vueAvantZoom) { table.vue = vueAvantZoom; vueAvantZoom = null; objetZoome = null; } // second double clic : retour à la vue d'avant
  else { if (objetZoome !== id || !vueAvantZoom) vueAvantZoom = { ...table.vue }; objetZoome = id; table.vue = cadre; } // cadre l'objet en retenant d'où l'on vient
  appliquerVue(); // applique
  sauver(); // retient
}

// Ouvre en gros plan l'original d'une page du classeur (Retour ramène à la table).
function ouvrirPiece(o: PieceTable): void {
  if (o.source === 'carnet') {
    if (!carnetOuvrir(o.refId)) { showToast("Ce carnet n'existe plus : tu peux retirer la page de la table.", 'error'); return; } // supprimé
    showScreen('lonelog', 'table'); // affiche
  } else {
    if (!oracleOuvrir(o.refId)) { showToast("Cet oracle n'existe plus : tu peux retirer la page de la table.", 'error'); return; } // supprimé
    showScreen('oracles', 'table'); // affiche
  }
}

// Remplit l'élément d'une page du classeur : titre dans la poignée, extrait à lire (on zoome pour lire de près), bouton pour l'ouvrir en gros plan.
function remplirPiece(e: HTMLElement, o: PieceTable): void {
  e.classList.add('tb-fiche', 'tb-piece'); // même carte que les fiches
  e.dataset.source = o.source; // carnet ou oracle (teinte)
  const tete = e.querySelector('.tb-tete'); // poignée : elle porte le titre
  if (tete) tete.textContent = o.nom || 'Sans titre'; // titre (texte brut)
  const corps = el('div', 'tb-fiche-corps'); // extrait
  for (const l of o.lignes) corps.append(el('p', 'tb-fiche-ligne', l)); // une ligne par info
  const b = el('button', 'btn tb-fiche-ouvrir', o.source === 'carnet' ? 'Ouvrir le carnet' : "Ouvrir l'oracle"); // gros plan
  b.type = 'button'; // pas un envoi de formulaire
  b.addEventListener('click', () => ouvrirPiece(o)); // ouvre
  const z = el('button', 'btn tb-fiche-ouvrir tb-zoomer', '🔍 Lire de près'); // zoomer dans la page
  z.type = 'button'; // pas un envoi de formulaire
  z.addEventListener('click', () => zoomerDans(o.id)); // cadre la page
  const pied = el('div', 'tb-fiche-pied'); // les deux boutons côte à côte
  pied.append(z, b); // assemblés
  corps.append(pied); // boutons
  e.append(corps, el('div', 'tb-coin')); // extrait et coin de redimensionnement
}

// Remplit l'élément d'une fiche : nom dans la poignée, résumé, bouton pour ouvrir la fiche complète.
function remplirFiche(e: HTMLElement, o: FicheTable): void {
  e.classList.add('tb-fiche'); // fiche
  e.dataset.jeu = o.jeu; // jeu d'origine (teinte)
  const tete = e.querySelector('.tb-tete'); // poignée : elle porte le nom
  if (tete) tete.textContent = o.nom || 'Sans nom'; // nom (texte brut)
  const corps = el('div', 'tb-fiche-corps'); // résumé
  for (const l of o.lignes) corps.append(el('p', 'tb-fiche-ligne', l)); // une ligne par info
  const b = el('button', 'btn tb-fiche-ouvrir', 'Ouvrir la fiche'); // fiche complète
  b.type = 'button'; // pas un envoi de formulaire
  b.addEventListener('click', () => ouvrirFiche(o)); // ouvre
  corps.append(b); // bouton
  e.append(corps, el('div', 'tb-coin')); // résumé et coin de redimensionnement
}

// Remplit l'élément d'un pion : une tranche sombre (l'épaisseur), le dessus clair et brillant, l'étiquette, le coin pour le grossir.
function remplirPion(e: HTMLElement, o: Pion): void {
  e.classList.add('tb-pion'); // pion
  e.dataset.couleur = o.couleur; // couleur du socle
  e.dataset.forme = o.forme; // forme du socle
  e.title = o.nom || (o.lien ? 'Pion lié à une fiche' : 'Pion'); // info-bulle (texte brut)
  e.setAttribute('aria-label', o.nom ? `Pion ${o.nom}` : 'Pion'); // accessibilité
  const socle = el('div', 'tb-pion-socle'); // ensemble qui porte l'ombre et se soulève
  socle.append(el('div', 'tb-pion-tranche'), el('div', 'tb-pion-dessus')); // épaisseur puis dessus
  const marque = el('span', 'tb-pion-etiquette', o.etiquette || initiale(o.nom)); // initiale ou numéro
  marque.style.fontSize = `${Math.round(o.w * (Array.from(marque.textContent ?? '').length > 2 ? 0.28 : Array.from(marque.textContent ?? '').length > 1 ? 0.36 : 0.46))}px`; // le texte suit la taille du pion
  socle.append(marque); // étiquette
  e.append(socle, el('div', 'tb-coin')); // socle et coin de redimensionnement
}

// Fabrique l'élément d'un objet : poignée (en haut), contenu selon le type, coin pour redimensionner.
function fabriquer(o: ObjetTable): HTMLElement {
  const e = el('div', 'tb-objet'); // objet
  e.dataset.id = o.id; // identifiant
  if (o.type !== 'pion') e.append(el('div', 'tb-tete')); // poignée pour déplacer (un pion se saisit n'importe où)
  if (o.type === 'pion') {
    remplirPion(e, o); // socle, étiquette, coin
  } else if (o.type === 'sticky') {
    e.classList.add('tb-note'); // note
    e.dataset.couleur = o.couleur; // couleur
    const t = el('textarea', 'tb-texte'); // zone de texte
    t.value = o.texte; // contenu
    t.maxLength = 5000; // limite
    t.setAttribute('aria-label', 'Texte de la note'); // accessibilité
    t.placeholder = 'Écris ici…'; // indice
    t.spellcheck = false; // pas de soulignement rouge sur une table de jeu
    t.addEventListener('input', () => { table.objets = ecrire(table.objets, o.id, t.value); sauver(); }); // enregistre la frappe sans tout redessiner
    t.addEventListener('focus', () => choisir(o.id)); // écrire sélectionne
    e.append(t); // zone de texte
    e.append(el('div', 'tb-coin')); // coin de redimensionnement
  } else if (o.type === 'carte') {
    remplirCarte(e, o); // carte et ses pins
  } else if (o.type === 'fiche') {
    remplirFiche(e, o); // fiche de personnage en version carte
  } else if (o.type === 'piece') {
    remplirPiece(e, o); // carnet ou oracle en version carte
  } else if (o.type === 'ecriture') {
    e.classList.add('tb-ecriture'); // feuille d'écriture
    const tete = e.querySelector('.tb-tete'); // poignée
    if (tete) tete.textContent = 'Écriture'; // titre
    const zone = el('div', 'tb-encre-zone'); // zone d'écriture
    const encre = fabriquerEncre(o); // encre
    if (encre) zone.append(encre); // dans la zone
    e.append(zone, el('div', 'tb-coin')); // zone et coin de redimensionnement
  } else {
    e.classList.add('tb-inconnu'); // objet d'un type inconnu
    e.append(el('p', 'tb-inconnu-texte', `Objet « ${o.typeOrigine} » : ta version de l'app ne sait pas encore l'afficher. Il est gardé tel quel.`)); // explication
  }
  placer(e, o); // place
  return e;
}

// Redessine tous les objets (changement de table, ajout, suppression…).
function rendre(): void {
  const monde = byId('tb-monde'); // canevas
  monde.replaceChildren(); // vide
  vuesEl = new Map(); // oublie les anciens éléments
  for (const o of ordreDeDessin(table.objets)) {
    const e = fabriquer(o); // élément
    vuesEl.set(o.id, e); // mémorise
    monde.append(e); // ajoute
  }
  if (selection && !objet(selection)) selection = null; // la sélection a disparu
  if (pinSel && !carteDe(table.objets, pinSel.carteId)?.pins.some((p) => p.id === pinSel?.pinId)) pinSel = null; // le pin a disparu
  majSelection(); // état de la sélection
  majPanneauPin(false); // panneau du pin
  if (grilleOuverte) majPanneauGrille(); // panneau de la grille
  byId('tb-vide').hidden = table.objets.length > 0; // indice de table vide
  appliquerVue(); // vue
}

// Met à jour l'apparence de la sélection et la barre d'outils.
function majSelection(): void {
  for (const [id, e] of vuesEl) e.classList.toggle('selectionne', id === selection); // contour
  const o = selection ? objet(selection) : undefined; // objet sélectionné
  byId('tb-selection').hidden = !o; // barre visible seulement avec une sélection
  for (const b of Array.from(byId('tb-couleurs').children) as HTMLElement[]) {
    b.hidden = o?.type !== 'sticky'; // les couleurs ne concernent que les notes
    b.setAttribute('aria-pressed', String(o?.type === 'sticky' && o.couleur === b.dataset.couleur)); // couleur actuelle
  }
  const carte = o?.type === 'carte'; // une carte est sélectionnée
  byId('tb-grille-ouvrir').hidden = !carte; // bouton « Grille »
  byId('tb-carte-nom').hidden = !carte; // bouton « Renommer »
  byId('tb-dupliquer').hidden = o?.type === 'piece' || (o?.type === 'fiche' && o.genre !== 'pnj'); // un PJ ou une page ne se duplique pas ; un PNJ se photocopie
}

// Sélectionne un objet et le met dessus.
function choisir(id: string | null, devant: boolean = true): void {
  if (id !== selection) { pinSel = null; majPanneauPin(false); if (grilleOuverte && grilleOuverte !== id) fermerGrille(); } // changer d'objet ferme les panneaux
  if (id && id !== selection && devant) {
    const avant = table.objets; // ordre actuel
    table.objets = mettreDevant(table.objets, id); // dessus
    if (table.objets !== avant) { const o = objet(id); const e = vuesEl.get(id); if (o && e) e.style.zIndex = String(Math.round(o.z)); sauver(); } // met à jour l'empilement sans tout redessiner
  }
  selection = id; // nouvelle sélection
  majSelection(); // montre
}

// ───────────── Actions sur les objets ─────────────

// Ajoute une note au milieu de ce qu'on voit.
function ajouterNote(): void {
  const { w, h } = taille(); // surface visible
  const c = versCanevas(table.vue, (w || 600) / 2, (h || 400) / 2); // centre de la vue, en unités du canevas
  const decalage = (table.objets.length % 6) * 18; // chaque note neuve est un peu décalée : on les distingue
  const n = creerNote(table.objets, c.x + decalage, c.y + decalage, couleurChoisie()); // note neuve
  table.objets = [...table.objets, n]; // ajoutée
  selection = n.id; // sélectionnée
  rendre(); // redessine
  sauver(); // enregistre
  vuesEl.get(n.id)?.querySelector('textarea')?.focus({ preventScroll: true }); // prête à écrire
}

// Ajoute une feuille d'écriture au milieu de ce qu'on voit, et allume l'encre (la souris peut y écrire ; le stylet n'en a pas besoin).
function ajouterEcriture(): void {
  const c = centreVu(); // centre de la vue
  const decalage = (table.objets.length % 6) * 18; // chaque feuille neuve est un peu décalée
  const n = creerEcriture(table.objets, c.x + decalage, c.y + decalage); // feuille neuve
  table.objets = [...table.objets, n]; // ajoutée
  selection = n.id; // sélectionnée
  rendre(); // redessine
  sauver(); // enregistre
  choisirOutil('stylo'); // l'encre est prête
}

// Couleur de la dernière note utilisée (jaune au départ), pour que les notes neuves se ressemblent si on le veut.
let derniereCouleur: CouleurNote = 'jaune';
function couleurChoisie(): CouleurNote {
  return derniereCouleur; // dernière couleur choisie
}

// Change la couleur de la note sélectionnée.
function colorier(c: CouleurNote): void {
  if (!selection) return; // rien de sélectionné
  derniereCouleur = c; // retenue pour les prochaines
  table.objets = recolorer(table.objets, selection, c); // couleur
  const e = vuesEl.get(selection); // élément
  if (e) e.dataset.couleur = c; // apparence
  majSelection(); // état des pastilles
  sauver(); // enregistre
}

// Efface de la banque les images que plus aucune table n'utilise (parmi `candidats`).
function libererImages(candidats: string[]): void {
  const libres = imagesLibres(tables, candidats); // inutilisées
  if (!libres.length) return; // rien à faire
  for (const id of libres) imagesLues.delete(id); // oublie la copie en mémoire
  void banquePrete.then((b) => Promise.all(libres.map((id) => b.supprimer(id)))); // efface
}

// Ajoute une carte à partir d'un fichier image, centrée sur (cx, cy) du canevas. Rend vrai si elle est posée.
async function ajouterCarte(f: File, cx: number, cy: number): Promise<boolean> {
  const cible = table; // la table reste celle où on a déposé l'image, même si on en change pendant la réduction
  if (!f.type.startsWith('image/')) { showToast(`« ${f.name} » n'est pas une image.`, 'error'); return false; } // pas une image
  if (cible.objets.filter((o) => o.type === 'carte').length >= MAX_CARTES) { showToast(`Trop de cartes sur cette table (${MAX_CARTES} au plus).`, 'error'); return false; } // limite
  let r; // image réduite
  try { r = await reduireImage(f); } catch (e) { showToast(e instanceof Error && e.message ? e.message : `« ${f.name} » : image illisible.`, 'error'); return false; } // illisible
  const banque = await banquePrete; // banque prête
  const imageId = nouvelId(); // identifiant de l'image
  if (!(await banque.ecrire(imageId, r.data))) { showToast("Stockage de l'appareil plein ou bloqué : l'image n'est pas enregistrée.", 'error'); return false; } // refus du stockage
  const nom = f.name.replace(/\.[^.]*$/, '').trim().slice(0, MAX_NOM_PIN) || 'Carte'; // nom du fichier sans extension
  const c = creerCarte(cible.objets, cx, cy, imageId, r.w, r.h, nom); // carte neuve
  if (!c) { await banque.supprimer(imageId); showToast(`Trop de cartes sur cette table (${MAX_CARTES} au plus).`, 'error'); return false; } // limite
  imagesLues.set(imageId, Promise.resolve(r.data)); // déjà en mémoire : pas besoin de relire
  cible.objets = [...cible.objets, c]; // ajoutée
  if (cible === table) { selection = c.id; rendre(); } // montrée et sélectionnée
  sauver(); // enregistre
  if (!banque.durable && !banqueAvertie) { banqueAvertie = true; showToast("Cet appareil n'enregistre pas les images (navigation privée ?) : elles seront perdues à la fermeture. Exporte la table pour les garder.", 'error'); } // prévient une fois
  return true;
}

// Demande la page d'un PDF à poser (aperçu, précédente / suivante) ; rend la page en image, ou null si on annule ou si le PDF est illisible.
async function pageDePdf(f: File): Promise<File | null> {
  let pdf; // PDF ouvert
  try { pdf = await ouvrirPdf(f); } catch (e) { showToast(e instanceof Error && e.message ? `« ${f.name} » : ${e.message}` : `« ${f.name} » : PDF illisible.`, 'error'); return null; } // illisible
  const lu = pdf; // copie non nulle pour les fonctions internes
  const base = f.name.replace(/\.[^.]*$/, '').trim() || 'Carte'; // nom sans extension
  const champ = byId<HTMLInputElement>('pdf-page'); // numéro de page
  const apercu = byId<HTMLCanvasElement>('pdf-apercu'); // aperçu
  const erreur = byId('pdf-err'); // message d'erreur
  byId('pdf-nom').textContent = f.name; // nom du fichier (texte brut)
  byId('pdf-total').textContent = `${lu.pages} au total`; // nombre de pages
  champ.max = String(lu.pages); // borne
  champ.value = '1'; // première page
  erreur.textContent = ''; // pas d'erreur
  let tour = 0; // numéro du dernier aperçu demandé (les réponses tardives sont ignorées)
  const page = (): number => pageChoisie(champ.value, lu.pages); // page voulue
  const montrer = async (): Promise<void> => {
    const moi = ++tour; // cet aperçu
    try { const c = document.createElement('canvas'); await lu.dessiner(page(), c, 600); if (moi !== tour) return; apercu.width = c.width; apercu.height = c.height; apercu.getContext('2d')?.drawImage(c, 0, 0); erreur.textContent = ''; } // aperçu léger
    catch { if (moi === tour) erreur.textContent = 'Cette page ne peut pas être dessinée.'; } // page cassée
  };
  const dlg = byId<HTMLDialogElement>('dialog-pdf'); // fenêtre
  return new Promise<File | null>((fini) => {
    let choisi = false; // « Poser la page » a été pressé
    const ecouteurs: Array<[HTMLElement, string, () => void]> = [ // les écouteurs à retirer à la fermeture
      [champ, 'input', () => void montrer()],
      [byId('pdf-prec'), 'click', () => { champ.value = String(Math.max(1, page() - 1)); void montrer(); }],
      [byId('pdf-suiv'), 'click', () => { champ.value = String(Math.min(lu.pages, page() + 1)); void montrer(); }],
      [byId('btn-pdf-ok'), 'click', () => { choisi = true; dlg.close(); }],
      [dlg, 'close', () => {
        for (const [e, t, h] of ecouteurs) e.removeEventListener(t, h); // nettoie
        tour++; // ignore un aperçu en cours
        const n = page(); // page retenue
        if (!choisi) { lu.fermer(); fini(null); return; } // annulé
        const nom = lu.pages > 1 ? `${base} p.${n}` : base; // nom de la carte
        pagePdfEnFichier(lu, n, `${nom}.png`).then((fic) => fini(fic), (e) => { showToast(e instanceof Error && e.message ? e.message : 'Page illisible.', 'error'); fini(null); }).finally(() => lu.fermer()); // rend la page
      }],
    ];
    for (const [e, t, h] of ecouteurs) e.addEventListener(t, h); // branche
    openDialog('dialog-pdf'); // ouvre
    void montrer(); // premier aperçu
  });
}

// Ajoute plusieurs images ou PDF (choix de fichiers, glisser-déposer, collage), un peu décalés pour qu'on les distingue.
async function ajouterCartes(fichiers: File[], cx: number, cy: number): Promise<void> {
  let n = 0; // cartes posées
  for (const f0 of fichiers.slice(0, 10)) {
    const f = estPdf(f0) ? await pageDePdf(f0) : f0; // un PDF devient d'abord l'image de la page choisie
    if (f && await ajouterCarte(f, cx + n * 40, cy + n * 40)) n++; // une par une
  }
  if (n) showToast(n === 1 ? 'Carte posée sur la table.' : `${n} cartes posées sur la table.`, 'ok'); // résultat
}

// Le point du canevas au milieu de ce qu'on voit.
function centreVu(): { x: number; y: number } {
  const { w, h } = taille(); // surface visible
  return versCanevas(table.vue, (w || 600) / 2, (h || 400) / 2); // centre, en unités du canevas
}

// Pose un pin sur la carte `carteId` au point de l'écran (clientX, clientY), puis ouvre son panneau.
function poserPin(carteId: string, clientX: number, clientY: number, auDoigt: boolean): void {
  const zone = vuesEl.get(carteId)?.querySelector<HTMLElement>('.tb-carte-img'); // zone de l'image
  if (!zone) return; // pas affichée
  const r = zone.getBoundingClientRect(); // sa place à l'écran
  if (r.width < 1 || r.height < 1) return; // invisible
  const couleur = derniereCouleurPin; // couleur de la dernière fois
  const res = ajouterPin(table.objets, carteId, (clientX - r.left) / r.width, (clientY - r.top) / r.height, couleur); // pin neuf
  if (!res) { showToast('Trop de pins sur cette carte (200 au plus).', 'error'); return; } // limite
  table.objets = res.objets; // ajouté
  rendre(); // redessine
  sauver(); // enregistre
  selectionnerPin(carteId, res.pin.id, !auDoigt); // ouvre le panneau (au clavier : prêt à nommer)
}

let derniereCouleurPin: CouleurPin = 'rouge'; // couleur des pins neufs

// Ouvre (ou ferme, avec null) le panneau d'un pin.
function selectionnerPin(carteId: string | null, pinId: string | null, focus: boolean = false): void {
  pinSel = carteId && pinId ? { carteId, pinId } : null; // nouveau pin ouvert
  majPanneauPin(true); // panneau
  if (pinSel && focus) { const n = byId<HTMLInputElement>('tb-pin-nom'); n.focus({ preventScroll: true }); n.select(); } // prêt à nommer
}

// Le pin ouvert dans le panneau (undefined si aucun).
function pinOuvert(): Pin | undefined {
  return pinSel ? carteDe(table.objets, pinSel.carteId)?.pins.find((p) => p.id === pinSel?.pinId) : undefined; // pin trouvé
}

// Met à jour le panneau du pin ; `remplir` recopie nom et note (à faire à l'ouverture seulement : pas en cours de frappe).
function majPanneauPin(remplir: boolean): void {
  const p = pinOuvert(); // pin ouvert
  byId('tb-pin-panneau').hidden = !p; // visible s'il y en a un
  for (const [cid, e] of vuesEl) for (const x of Array.from(e.querySelectorAll<HTMLElement>('.tb-pin'))) x.classList.toggle('selectionne', pinSel?.carteId === cid && x.dataset.pin === pinSel.pinId); // contour du pin ouvert
  if (!p) return; // rien d'autre à faire
  if (remplir) { byId<HTMLInputElement>('tb-pin-nom').value = p.nom; byId<HTMLTextAreaElement>('tb-pin-note').value = p.note; } // textes
  for (const b of Array.from(byId('tb-pin-couleurs').children) as HTMLElement[]) b.setAttribute('aria-pressed', String(b.dataset.couleur === p.couleur)); // couleur actuelle
}

// Change nom, note ou couleur du pin ouvert, sans tout redessiner.
function changerPinOuvert(ch: { nom?: string; note?: string; couleur?: CouleurPin }): void {
  if (!pinSel) return; // aucun pin ouvert
  table.objets = modifierPin(table.objets, pinSel.carteId, pinSel.pinId, ch); // enregistre
  const p = pinOuvert(); // pin à jour
  const e = elementPin(pinSel.carteId, pinSel.pinId); // son élément
  if (p && e) { e.title = p.note; e.dataset.couleur = p.couleur; const n = e.querySelector('.tb-pin-nom'); if (n) n.textContent = p.nom; } // apparence
  if (ch.couleur && p) { derniereCouleurPin = p.couleur; byId('tb-outil-tete').dataset.couleur = p.couleur; majPanneauPin(false); } // couleur retenue pour les pins neufs
  sauver(); // enregistre
}

// Supprime le pin ouvert (confirmation s'il a une note).
function supprimerPinOuvert(): void {
  const p = pinOuvert(); // pin
  if (!pinSel || !p) return; // aucun
  if (p.note.trim() && !window.confirm(`Supprimer le pin « ${p.nom} » et sa note ?`)) return; // refus
  table.objets = retirerPin(table.objets, pinSel.carteId, pinSel.pinId); // retiré
  pinSel = null; // fermé
  rendre(); // redessine
  sauver(); // enregistre
}

// Renomme la carte sélectionnée.
function renommerSelection(): void {
  const o = selection ? objet(selection) : undefined; // objet
  if (!o || o.type !== 'carte') return; // pas une carte
  const nom = window.prompt('Nom de la carte :', o.nom); // demande le nom
  if (nom === null) return; // annulé
  table.objets = renommerCarte(table.objets, o.id, nom); // renommée
  rendre(); // redessine
  sauver(); // enregistre
}

// Supprime l'objet sélectionné (en demandant confirmation s'il contient du texte ou s'il est d'un type inconnu).
function supprimerSelection(): void {
  const o = selection ? objet(selection) : undefined; // objet
  if (!o) return; // rien
  const important = o.type === 'inconnu' || o.type === 'carte' || (o.type === 'ecriture' && o.traits.length > 0) || (o.type === 'sticky' && o.texte.trim() !== ''); // il y a quelque chose à perdre
  const question = o.type === 'inconnu' ? 'Supprimer cet objet ? Ta version de l\'app ne sait pas le recréer.' : o.type === 'carte' ? `Supprimer la carte « ${o.nom || 'sans nom'} » et ses ${o.pins.length} pin(s) ? L'image sera effacée de l'appareil (pense à exporter la table avant).` : o.type === 'ecriture' ? 'Supprimer cette feuille et son écriture ?' : 'Supprimer cette note ?'; // texte de la question
  if (important && !window.confirm(question)) return; // refus
  table.objets = retirer(table.objets, o.id); // retirée
  if (o.type === 'fiche') retirerPhotocopie(o); // une photocopie de PNJ disparaît avec sa carte
  if (o.type === 'carte') libererImages([o.imageId]); // son image n'a plus de raison d'être gardée (sauf copie ailleurs)
  selection = null; // plus de sélection
  rendre(); // redessine
  sauver(); // enregistre
}

// Efface la fiche photocopiée d'un PNJ quand sa carte quitte la table (si aucune autre carte de cette table ne s'en sert).
function retirerPhotocopie(o: FicheTable): void {
  if (o.genre !== 'pnj' || table.objets.some((x) => x.type === 'fiche' && x.jeu === o.jeu && x.persoId === o.persoId)) return; // pas une photocopie, ou encore utilisée
  if (o.jeu === 'brp') brpRetirerCopie(o.persoId); else characterRetirerCopie(o.persoId); // ne retire jamais un original (copie seulement)
}

// Duplique l'objet sélectionné (un PNJ est photocopié : nouvelle fiche indépendante).
function dupliquerSelection(): void {
  if (!selection) return; // rien
  const sel = objet(selection); // objet visé
  if (sel?.type === 'fiche') {
    if (sel.genre !== 'pnj') return; // un PJ n'a qu'une carte
    const copie = entreesPerso().find((x) => x.jeu === sel.jeu && x.persoId === sel.persoId); // fiche photocopiée
    const original = copie?.copieDe ? entreesPerso().find((x) => x.jeu === sel.jeu && x.persoId === copie.copieDe) : undefined; // son original
    if (original) poserChose({ sorte: 'perso', e: original }, sel.x + sel.w / 2 + 24, sel.y + sel.h / 2 + 24); // nouvelle photocopie à côté
    else showToast("L'original de ce PNJ n'existe plus.", 'error'); // supprimé
    return;
  }
  if (sel?.type === 'pion') { // un pion se copie avec le numéro suivant (s'il en avait un)
    const numerote = /^\d+$/.test(sel.etiquette); // étiquette numérique
    const p = creerPion(table.objets, sel.x + sel.w / 2 + 24, sel.y + sel.h / 2 + 24, { couleur: sel.couleur, forme: sel.forme, etiquette: numerote ? prochainNumero(table.objets) : sel.etiquette, nom: sel.nom, lien: sel.lien }); // copie
    if (!p) { showToast('Trop de pions sur cette table.', 'error'); return; } // plafond
    table.objets = [...table.objets, { ...p, w: sel.w, h: sel.h }]; // même taille
    selection = p.id; // sélectionnée
    rendre(); sauver(); // redessine et enregistre
    return;
  }
  const copie = dupliquerObjet(table.objets, selection); // copie
  if (!copie) return; // inconnu
  table.objets = [...table.objets, copie]; // ajoutée
  selection = copie.id; // sélectionnée
  rendre(); // redessine
  sauver(); // enregistre
}

// ───────────── Gestes ─────────────

// Gestes sur le fond : un doigt ou une souris déplace la vue, deux doigts déplacent et zooment.
function initGestesFond(): (pointeur: number) => void {
  const surface = byId('tb-surface'); // surface
  const doigts = new Map<number, Pt>(); // pointeurs posés sur le fond
  let depart: { v: typeof table.vue; a: Pt; b: Pt; ida: number; idb: number } | null = null; // état du pincement
  let deplace = 0; // distance parcourue par un seul pointeur (distingue un tap d'un glissement)
  let surImage = false; // le geste a commencé sur l'image d'une carte (un tap ne désélectionne pas la carte)

  surface.addEventListener('pointerdown', (e) => {
    const cible = e.target as HTMLElement; // élément touché
    const imageCarte = cible.closest('.tb-carte-img, .tb-encre-zone') !== null && cible.closest('.tb-pin') === null; // l'image d'une carte (hors pins) : on y déplace la vue, comme sur le fond
    const surObjet = cible.closest('.tb-objet') !== null && !imageCarte; // le doigt est sur une note, une poignée ou un pin
    if (cible.closest('.tb-selection, .tb-pin-panneau, .tb-grille-panneau, .tb-radial, .tb-outils, .tb-plateau, .tb-journal, .tb-raccourcis, .tb-encre-barre')) return; // la barre de sélection et le panneau du pin gèrent leurs boutons
    if (doigts.size === 0) surImage = imageCarte; // départ d'un geste
    if (surObjet && doigts.size === 0) return; // un premier doigt sur une note : c'est la note qui répond ; un second doigt, lui, peut pincer
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1) return; // clic droit : rien
    surface.setPointerCapture(e.pointerId); // on suit ce pointeur même hors de la surface
    doigts.set(e.pointerId, { x: e.clientX, y: e.clientY }); // note sa place
    if (doigts.size === 1) deplace = 0; // début d'un geste
    if (doigts.size === 2) { // deuxième doigt : pincement
      const [[ida, a], [idb, b]] = [...doigts.entries()]; // les deux doigts
      depart = { v: { ...table.vue }, a: { ...a }, b: { ...b }, ida, idb }; // état de départ
      deplace = 1e9; // ce n'est plus un tap
    }
    surface.classList.add('tb-attrape'); // curseur « main fermée »
    (document.activeElement as HTMLElement | null)?.blur?.(); // sort de la zone de texte
  });

  surface.addEventListener('pointermove', (e) => {
    const avant = doigts.get(e.pointerId); // ancienne place
    if (!avant) return; // pas un pointeur du fond
    if (appuiLong?.pointeur === e.pointerId && !appuiLong.bouge) return; // doigt encore immobile : on attend de savoir si c'est un appui long (la vue ne bouge pas)
    const maintenant = { x: e.clientX, y: e.clientY }; // nouvelle place
    doigts.set(e.pointerId, maintenant); // mémorise
    if (depart && doigts.size >= 2) { // pincement
      const a = doigts.get(depart.ida); // premier doigt
      const b = doigts.get(depart.idb); // second doigt
      if (a && b) { table.vue = pincer(depart.v, depart.a, depart.b, a, b); appliquerVue(); sauver(); } // zoom + déplacement
      return;
    }
    deplace += Math.abs(maintenant.x - avant.x) + Math.abs(maintenant.y - avant.y); // distance
    table.vue = glisser(table.vue, maintenant.x - avant.x, maintenant.y - avant.y); // déplace la vue
    appliquerVue(); // montre
    sauver(); // enregistre
  });

  const fin = (e: PointerEvent) => {
    if (!doigts.has(e.pointerId)) return; // pas à nous
    doigts.delete(e.pointerId); // lève le doigt
    if (doigts.size === 0 && deplace < 6 && e.type === 'pointerup') { if (surImage) selectionnerPin(null, null); else choisir(null); } // simple tap : sur une carte, ferme le pin ouvert ; sur le fond, désélectionne
    if (depart && doigts.size < 2) depart = null; // fin du pincement ; le doigt restant continue à déplacer
    if (doigts.size === 0) surface.classList.remove('tb-attrape'); // curseur normal
  };
  surface.addEventListener('pointerup', fin); // doigt levé
  surface.addEventListener('pointercancel', fin); // geste interrompu par le système

  // Molette : zoom autour du curseur (Ctrl + molette ou pincement du pavé tactile : plus sensible). Une note qui défile garde sa molette.
  surface.addEventListener('wheel', (e) => {
    const cible = e.target as HTMLElement; // élément sous le curseur
    if (!e.ctrlKey && cible.tagName === 'TEXTAREA' && cible.scrollHeight > cible.clientHeight) return; // la note défile
    e.preventDefault(); // pas de défilement ni de zoom de la page
    const r = surface.getBoundingClientRect(); // position de la surface
    table.vue = zoomerAutour(table.vue, facteurMolette(e.deltaY, e.deltaMode, e.ctrlKey), e.clientX - r.left, e.clientY - r.top); // zoom
    appliquerVue(); // montre
    sauver(); // enregistre
  }, { passive: false });

  // Lâche un pointeur (le menu radial l'a pris) : le fond ne le suit plus.
  return (pointeur: number) => {
    doigts.delete(pointeur); // oublié
    if (doigts.size < 2) depart = null; // plus de pincement
    if (doigts.size === 0) surface.classList.remove('tb-attrape'); // curseur normal
  };
}

// Gestes sur les objets (délégués au canevas) : déplacer par la poignée, redimensionner par le coin, déplacer un pin, poser un pin, sélectionner au toucher.
function initGestesObjets(): void {
  const monde = byId('tb-monde'); // canevas
  type Geste = { mode: 'deplacer' | 'taille' | 'pin'; id: string; x: number; y: number; pointeur: number; moved: number; pinId?: string; x0: number; y0: number; px0: number; py0: number; doigt: boolean }; // geste en cours
  let geste: Geste | null = null; // geste en cours

  monde.addEventListener('pointerdown', (e) => {
    const cible = e.target as HTMLElement; // élément touché
    const e0 = cible.closest<HTMLElement>('.tb-objet'); // objet touché
    if (!e0?.dataset.id) return; // pas un objet
    const id = e0.dataset.id; // identifiant
    const o = objet(id); // l'objet
    const pinEl = cible.closest<HTMLElement>('.tb-pin'); // pin touché
    const pin = pinEl?.dataset.pin && o?.type === 'carte' ? o.pins.find((p) => p.id === pinEl.dataset.pin) : undefined; // son état
    let mode: Geste['mode'] | null = null; // geste voulu
    if (pin) mode = 'pin'; // un pin : on le déplace (ou on l'ouvre d'un tap)
    else if (cible.closest('.tb-coin')) mode = 'taille'; // coin
    else if (cible.closest('.tb-tete, .tb-inconnu-texte')) mode = 'deplacer'; // poignée
    else if (deplacementArme === id) mode = 'deplacer';
    else if ((o?.type === 'fiche' || o?.type === 'piece' || o?.type === 'pion') && !cible.closest('button')) mode = 'deplacer'; // une fiche ou une page se saisit n'importe où (sauf son bouton) // déplacement choisi dans le menu radial : n'importe où sur l'objet
    choisir(id, mode === 'taille' || mode === 'deplacer'); // sélectionne ; seule une poignée met la carte devant (toucher l'image pour se déplacer ne doit pas la faire passer sur les notes)
    if (!mode) return; // le texte : la zone de texte gère (curseur, sélection) ; l'image : le fond déplace la vue
    e.preventDefault(); // pas de sélection de texte pendant le geste
    e.stopPropagation(); // le fond ne doit pas bouger
    (document.activeElement as HTMLElement | null)?.blur?.(); // ferme le clavier
    cible.setPointerCapture(e.pointerId); // suit le pointeur
    if (o?.type === 'pion' && mode === 'deplacer') e0.classList.add('tb-souleve'); // le pion est pris : il se soulève
    geste = { mode, id, x: e.clientX, y: e.clientY, pointeur: e.pointerId, moved: 0, pinId: pin?.id, x0: e.clientX, y0: e.clientY, px0: pin?.x ?? 0, py0: pin?.y ?? 0, doigt: e.pointerType !== 'mouse' }; // départ
  });

  monde.addEventListener('pointermove', (e) => {
    if (!geste || e.pointerId !== geste.pointeur) return; // pas notre geste
    if (appuiLong?.ouvert && appuiLong.pointeur === e.pointerId) return; // le menu radial est ouvert : le doigt vise un bouton, il ne déplace rien
    geste.moved += Math.abs(e.clientX - geste.x) + Math.abs(e.clientY - geste.y); // distance parcourue
    const dx = (e.clientX - geste.x) / table.vue.zoom; // déplacement en unités du canevas
    const dy = (e.clientY - geste.y) / table.vue.zoom; // idem
    geste.x = e.clientX; // nouvelle référence
    geste.y = e.clientY; // idem
    if (geste.mode === 'pin') { // déplace le pin dans l'image
      if (geste.moved < 6 || !geste.pinId) return; // pas encore un vrai glissement (un tap ne doit pas décaler le pin)
      const zone = vuesEl.get(geste.id)?.querySelector<HTMLElement>('.tb-carte-img'); // zone de l'image
      const r = zone?.getBoundingClientRect(); // sa taille à l'écran
      if (!r || r.width < 1 || r.height < 1) return; // invisible
      table.objets = placerPin(table.objets, geste.id, geste.pinId, geste.px0 + (e.clientX - geste.x0) / r.width, geste.py0 + (e.clientY - geste.y0) / r.height); // nouvelle place relative
      const p = carteDe(table.objets, geste.id)?.pins.find((x) => x.id === geste?.pinId); // pin à jour
      const pe = elementPin(geste.id, geste.pinId); // son élément
      if (p && pe) { pe.style.left = `${p.x * 100}%`; pe.style.top = `${p.y * 100}%`; } // met à jour sans tout redessiner
      sauver(); // enregistre
      return;
    }
    const pionTire = geste.mode === 'taille' ? objet(geste.id) : undefined; // un pion qu'on grossit reste carré
    table.objets = geste.mode === 'deplacer' ? deplacer(table.objets, geste.id, dx, dy) : pionTire?.type === 'pion' ? modifierPion(table.objets, geste.id, { taille: tailleApresTirage(pionTire, dx, dy) }) : redimensionner(table.objets, geste.id, dx, dy); // applique
    const o = objet(geste.id); // objet modifié
    const el0 = vuesEl.get(geste.id); // élément
    if (o && el0) { placer(el0, o); if (o.type === 'pion') { const m = el0.querySelector<HTMLElement>('.tb-pion-etiquette'); const n = Array.from(m?.textContent ?? '').length; if (m) m.style.fontSize = `${Math.round(o.w * (n > 2 ? 0.28 : n > 1 ? 0.36 : 0.46))}px`; } if (o.type === 'ecriture' || o.type === 'carte') redessinerEncre(el0, o); } // met à jour sans tout redessiner (l'encre suit la taille)
    sauver(); // enregistre
  });

  const fin = (e: PointerEvent) => {
    if (!geste || e.pointerId !== geste.pointeur) return; // pas notre geste
    const g = geste; // geste terminé
    geste = null; // libre
    vuesEl.get(g.id)?.classList.remove('tb-souleve'); // le pion est reposé
    if (appuiLong?.ouvert && appuiLong.pointeur === e.pointerId) return; // le menu radial a pris la main : ni tap ni pin ouvert
    if (g.mode === 'deplacer' && deplacementArme === g.id) desarmerDeplacement(); // le déplacement choisi est fait
    if (e.type !== 'pointerup' || g.moved >= 6) return; // interrompu ou glissé : rien de plus
    if (g.mode === 'pin' && g.pinId) selectionnerPin(g.id, g.pinId); // tap sur un pin : ouvre son panneau
    const touche = objet(g.id); // objet touché
    if (g.mode === 'deplacer' && touche?.type === 'pion' && touche.lien) ouvrirLien(touche); // tap sur un pion lié : ouvre sa fiche
  };
  monde.addEventListener('pointerup', fin); // fin
  monde.addEventListener('pointercancel', fin); // interrompu
}

// ───────────── Menu radial (appui long) ─────────────

// Annule le déplacement choisi dans le menu radial.
function desarmerDeplacement(): void {
  if (deplacementArme) vuesEl.get(deplacementArme)?.classList.remove('tb-arme'); // retire le contour
  deplacementArme = null; // plus rien d'armé
}

// Choisit de déplacer un objet : le prochain glisser dessus le déplace.
function armerDeplacement(id: string): void {
  desarmerDeplacement(); // un seul à la fois
  deplacementArme = id; // armé
  vuesEl.get(id)?.classList.add('tb-arme'); // contour pointillé
  showToast('Glisse l\'objet où tu veux, puis lève le doigt.', 'ok'); // consigne
}

// Les boutons du menu radial d'un objet (ou d'un pin de carte). (clientX, clientY) : le point pressé.
function entreesRadial(id: string, pinId: string | undefined, clientX: number, clientY: number): EntreeRadial[] {
  const o = objet(id); // objet visé
  if (!o) return []; // disparu
  if (pinId && o.type === 'carte') { // menu d'un pin
    const choixCouleur: EntreeRadial[] = PIN_COULEURS.map((c) => ({ libelle: PIN_LIBELLE[c], signe: '', teinte: c, action: () => { pinSel = { carteId: id, pinId }; changerPinOuvert({ couleur: c }); majPanneauPin(true); } })); // une pastille par couleur
    return [
      { libelle: 'Modifier', signe: '✎', action: () => selectionnerPin(id, pinId, true) }, // nom et note
      { libelle: 'Couleur', signe: '◐', sous: choixCouleur }, // couleurs
      { libelle: 'Supprimer', signe: '✖', danger: true, action: () => { pinSel = { carteId: id, pinId }; supprimerPinOuvert(); } }, // retire
    ];
  }
  if (o.type === 'pion') return entreesPion(o); // menu propre aux pions
  const commun: EntreeRadial[] = [
    { libelle: 'Zoomer', signe: '🔍', action: () => zoomerDans(id) }, // cadre l'objet
    { libelle: 'Déplacer', signe: '✥', action: () => armerDeplacement(id) }, // puis glisser
    { libelle: 'Dupliquer', signe: '⧉', action: dupliquerSelection }, // copie
    { libelle: 'Devant', signe: '⬆', action: () => { table.objets = mettreDevant(table.objets, id); rendre(); sauver(); } }, // au premier plan
    { libelle: 'Supprimer', signe: '✖', danger: true, action: supprimerSelection }, // retire
  ];
  const encreMenu = (): EntreeRadial => ({
    libelle: 'Encre', signe: '✒', sous: [
      { libelle: 'Stylo', signe: '✒', action: () => choisirOutil('stylo') }, // écrire
      { libelle: 'Surligneur', signe: '🖍', action: () => choisirOutil('surligneur') }, // surligner
      { libelle: 'Gomme', signe: '⌫', action: () => choisirOutil('gomme') }, // effacer des traits
      { libelle: 'Couleur', signe: '◐', sous: ENCRES.map((c): EntreeRadial => ({ libelle: c[0].toUpperCase() + c.slice(1), signe: c === couleurEncre() ? '✓' : '', teinte: c, encre: true, action: () => choisirCouleur(c) })) }, // couleurs d'encre
      { libelle: styletSurCartes() ? 'Stylet : écrit' : 'Stylet : déplace', signe: '✍', action: () => { reglerStyletCartes(!styletSurCartes()); showToast(styletSurCartes() ? 'Le stylet écrit sur les cartes.' : 'Le stylet déplace les cartes comme un doigt.', 'ok'); } }, // réglage du stylet sur les cartes
      { libelle: 'Annuler', signe: '↶', action: annulerEncre }, // dernier trait
      { libelle: 'Tout effacer', signe: '✖', danger: true, action: () => { if (traitsDe(objet(id)).length && window.confirm('Effacer toute l\'encre de cet objet ? (tu pourras annuler)')) toutEffacer(id); } }, // vide
    ],
  }); // sous-menu de l'encre
  if (o.type === 'ecriture') return [encreMenu(), ...commun]; // feuille d'écriture
  if (o.type === 'sticky') {
    const couleurs: EntreeRadial[] = COULEURS.map((c) => ({ libelle: COULEUR_LIBELLE[c], signe: '', teinte: c, couleurNote: true, action: () => colorier(c) })); // une pastille par couleur
    return [{ libelle: 'Couleur', signe: '◐', sous: couleurs }, ...commun]; // couleur d'abord
  }
  if (o.type === 'fiche') return [{ libelle: 'Ouvrir', signe: '📖', action: () => ouvrirFiche(o) }, ...commun.filter((x) => x.libelle !== 'Dupliquer' || o.genre === 'pnj').map((x) => (x.libelle === 'Dupliquer' ? { ...x, libelle: 'Photocopier' } : x))]; // fiche complète d'abord ; un PNJ se photocopie
  if (o.type === 'piece') return [{ libelle: 'Ouvrir', signe: '📖', action: () => ouvrirPiece(o) }, ...commun.filter((x) => x.libelle !== 'Dupliquer')]; // gros plan d'abord
  if (o.type === 'carte') {
    const zone = vuesEl.get(id)?.querySelector<HTMLElement>('.tb-carte-img'); // zone de l'image
    const r = zone?.getBoundingClientRect(); // sa place
    const surImage = !!r && clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom; // le doigt est sur l'image
    const haut: EntreeRadial[] = [];
    if (surImage) haut.push({ libelle: 'Pin ici', signe: '📍', action: () => poserPin(id, clientX, clientY, true) }); // pin à l'endroit pressé
    haut.push({ libelle: 'Grille', signe: '⬡', action: () => ouvrirGrille(id) }); // échelle et hexagones
    haut.push({ libelle: 'Renommer', signe: '✎', action: renommerSelection }); // nom
    haut.push(encreMenu()); // encre sur la carte
    return [...haut, ...commun]; // puis les actions communes
  }
  return commun.filter((e) => e.libelle !== 'Dupliquer'); // objet inconnu : on ne sait pas le copier proprement
}

// Ouvre le menu radial d'un objet autour du point (clientX, clientY).
function ouvrirMenuObjet(id: string, pinId: string | undefined, clientX: number, clientY: number, pointeur?: number): void {
  if (!objet(id)) return; // disparu
  choisir(id, false); // l'objet est sélectionné (les actions du menu s'y appliquent)
  const entrees = entreesRadial(id, pinId, clientX, clientY); // boutons
  if (entrees.length) ouvrirRadial(byId('tb-surface'), clientX, clientY, entrees, pointeur); // ouvre
}

// Appui long (doigt ou souris maintenu 0,45 s sans bouger) ou clic droit sur un objet : menu radial.
function initAppuiLong(lacher: (pointeur: number) => void): void {
  const surface = byId('tb-surface'); // surface
  const annuler = (): void => { if (appuiLong) window.clearTimeout(appuiLong.minuteur); }; // arrête l'attente
  surface.addEventListener('pointerdown', (e) => {
    if (appuiLong && !appuiLong.ouvert) { annuler(); appuiLong = null; } // un deuxième doigt : ce n'est plus un appui long
    const cible = e.target as HTMLElement; // élément touché
    if (deplacementArme && !cible.closest(`[data-id="${deplacementArme}"]`)) desarmerDeplacement(); // toucher ailleurs annule le déplacement choisi
    if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return; // un seul doigt, clic gauche
    if (cible.closest('.tb-radial, .tb-selection, .tb-pin-panneau, .tb-grille-panneau, .tb-outils, .tb-plateau, .tb-journal, .tb-raccourcis, .tb-encre-barre, .tb-coin, .tb-tete')) return; // pas sur l'interface, ni sur le coin ou la barre du haut (qui servent à déplacer tout de suite) ; le texte d'une note, lui, répond
    const objetEl = cible.closest<HTMLElement>('.tb-objet'); // objet touché
    const id = objetEl?.dataset.id; // son identifiant
    if (!id || deplacementArme === id) return; // pas un objet (ou déjà armé pour glisser)
    const pinId = cible.closest<HTMLElement>('.tb-pin')?.dataset.pin; // pin touché
    const dep = { pointeur: e.pointerId, x: e.clientX, y: e.clientY, id, pinId, ouvert: false, bouge: false, minuteur: 0 }; // appui en cours
    dep.minuteur = window.setTimeout(() => { // l'attente est finie : le doigt n'a pas bougé
      if (appuiLong !== dep || dep.bouge) return; // annulé entre-temps
      dep.ouvert = true; // le menu prend la main
      lacher(dep.pointeur); // le fond ne suit plus ce doigt
      navigator.vibrate?.(15); // petit retour tactile (si l'appareil en a un)
      if (document.activeElement instanceof HTMLTextAreaElement) document.activeElement.blur(); // une note : pas de clavier ni de curseur pendant le menu
      window.getSelection()?.removeAllRanges(); // pas de texte sélectionné par l'appui long
      ouvrirMenuObjet(dep.id, dep.pinId, dep.x, dep.y, dep.pointeur); // ouvre
    }, DELAI_APPUI_LONG);
    appuiLong = dep; // retenu
  }, true);
  surface.addEventListener('pointermove', (e) => {
    const a = appuiLong; // appui en cours
    if (!a || a.ouvert || a.bouge || e.pointerId !== a.pointeur) return; // rien à surveiller
    if (aBouge(e.clientX - a.x, e.clientY - a.y)) { a.bouge = true; annuler(); } // le doigt glisse : c'est un geste, pas un appui long
  });
  const fin = (e: PointerEvent): void => {
    if (!appuiLong || e.pointerId !== appuiLong.pointeur) return; // pas le doigt suivi
    annuler(); // plus d'attente
    appuiLong = null; // terminé (le menu, lui, reste ouvert pour un toucher)
  };
  surface.addEventListener('pointerup', fin); // doigt levé
  surface.addEventListener('pointercancel', fin); // geste interrompu
  window.addEventListener('pointerup', fin); // levé hors de la surface
  surface.addEventListener('contextmenu', (e) => { // clic droit à la souris : même menu
    const cible = e.target as HTMLElement; // élément touché
    if (cible.closest('.tb-pin-panneau, .tb-grille-panneau, .tb-radial, .tb-selection, .tb-encre-barre')) return; // les panneaux gardent le menu du navigateur
    e.preventDefault(); // pas le menu du navigateur sur la table (ni sur le texte d'une note : le menu radial le remplace)
    if (radialOuvert()) return; // l'appui long l'a déjà ouvert (le navigateur tactile envoie aussi ce clic droit)
    const objetEl = cible.closest<HTMLElement>('.tb-objet'); // objet touché
    if (!objetEl?.dataset.id) return; // fond : rien
    ouvrirMenuObjet(objetEl.dataset.id, cible.closest<HTMLElement>('.tb-pin')?.dataset.pin, e.clientX, e.clientY); // ouvre
  });
}

// ───────────── Pions ─────────────

const PION_LIBELLE: Record<CouleurPion, string> = { rouge: 'Rouge', bleu: 'Bleu', vert: 'Vert', jaune: 'Jaune', violet: 'Violet', noir: 'Noir', blanc: 'Blanc', orange: 'Orange' }; // noms lisibles
const FORME_LIBELLE: Record<FormePion, { nom: string; signe: string }> = { rond: { nom: 'Rond', signe: '●' }, carre: { nom: 'Carré', signe: '■' }, hexagone: { nom: 'Hexagone', signe: '⬢' } }; // noms et signes

// Pose un pion centré sur (cx, cy) du canevas et le sélectionne.
function poserPion(cx: number, cy: number, reglages: Parameters<typeof creerPion>[3] = {}): void {
  const p = creerPion(table.objets, cx, cy, reglages); // pion neuf
  if (!p) { showToast('Trop de pions sur cette table.', 'error'); return; } // plafond
  table.objets = [...table.objets, p]; // ajouté
  selection = p.id; // sélectionné
  rendre(); // redessine
  sauver(); // enregistre
}

// Ouvre la fiche liée à un pion (le même chemin que le bouton d'une carte de fiche).
function ouvrirLien(p: Pion): void {
  if (!p.lien) return; // pas de lien
  ouvrirFiche({ id: '', type: 'fiche', x: 0, y: 0, w: 0, h: 0, z: 0, jeu: p.lien.jeu, genre: 'pj', persoId: p.lien.persoId, nom: p.nom, lignes: [] }); // fiche complète
}

// Applique un changement au pion `id` et redessine.
function changerPion(id: string, ch: Parameters<typeof modifierPion>[2]): void {
  table.objets = modifierPion(table.objets, id, ch); // changé
  rendre(); // redessine
  sauver(); // enregistre
}

// Les boutons du menu radial d'un pion.
function entreesPion(o: Pion): EntreeRadial[] {
  const couleurs: EntreeRadial[] = PION_COULEURS.map((c) => ({ libelle: PION_LIBELLE[c], signe: c === o.couleur ? '✓' : '', teinte: c, pion: true, action: () => changerPion(o.id, { couleur: c }) })); // une pastille par couleur
  const formes: EntreeRadial[] = PION_FORMES.map((f) => ({ libelle: FORME_LIBELLE[f].nom, signe: FORME_LIBELLE[f].signe, action: () => changerPion(o.id, { forme: f }) })); // formes
  const fiches = table.objets.filter((x): x is FicheTable => x.type === 'fiche').slice(0, 6); // fiches posées sur la table
  const liens: EntreeRadial[] = fiches.map((f) => ({ libelle: f.nom || 'Sans nom', signe: '📖', action: () => changerPion(o.id, { lien: { jeu: f.jeu, persoId: f.persoId }, nom: f.nom, etiquette: initiale(f.nom) || o.etiquette }) })); // lier à une fiche
  if (o.lien) liens.push({ libelle: 'Délier', signe: '✖', action: () => changerPion(o.id, { lien: null }) }); // retire le lien
  return [
    { libelle: 'Nom', signe: '✎', action: () => { const n = window.prompt('Nom du pion (et initiale affichée si tu laisses l\'étiquette vide) :', o.nom); if (n !== null) changerPion(o.id, { nom: n }); } }, // nom
    { libelle: 'Étiquette', signe: '#', action: () => { const t = window.prompt('Initiale ou numéro affiché sur le pion (3 caractères au plus) :', o.etiquette); if (t !== null) changerPion(o.id, { etiquette: etiquetteSure(t) }); } }, // étiquette
    { libelle: 'Couleur', signe: '◐', sous: couleurs }, // couleurs
    { libelle: 'Forme', signe: '⬢', sous: formes }, // formes
    ...(liens.length ? [{ libelle: 'Fiche', signe: '📖', sous: liens } as EntreeRadial] : []), // liens possibles
    ...(o.lien ? [{ libelle: 'Ouvrir', signe: '↗', action: () => ouvrirLien(o) } as EntreeRadial] : []), // ouvre la fiche liée
    { libelle: 'Dupliquer', signe: '⧉', action: dupliquerSelection }, // copie
    { libelle: 'Supprimer', signe: '✖', danger: true, action: supprimerSelection }, // retire
  ];
}

// Le pion de la barre : on le saisit, on le glisse sur la table, on le lâche là où il doit être (un simple tap en pose un au milieu).
function initOutilPion(): void {
  const outil = byId('tb-outil-pion'); // le pion de la barre
  outil.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return; // clic gauche seulement
    e.preventDefault(); // pas de sélection
    e.stopPropagation(); // la table ne bouge pas
    outil.setPointerCapture(e.pointerId); // suit le doigt partout
    const decalage = e.pointerType === 'mouse' ? 0 : -48; // au doigt, le pion est un peu au-dessus pour rester visible
    const fantome = el('div', 'tb-pion-fantome'); // pion qui suit le doigt
    fantome.append(el('div', 'tb-pion-tranche'), el('div', 'tb-pion-dessus')); // épaisseur et dessus
    document.body.append(fantome); // au-dessus de tout
    const x0 = e.clientX; const y0 = e.clientY; // départ
    let parcouru = 0; // distance parcourue
    const suivre = (ev: PointerEvent): void => {
      fantome.style.left = `${ev.clientX}px`; // centré sous le doigt
      fantome.style.top = `${ev.clientY + decalage}px`; // idem
      parcouru = Math.max(parcouru, Math.hypot(ev.clientX - x0, ev.clientY - y0)); // distance max
    };
    suivre(e); // première place
    const fini = (ev: PointerEvent): void => {
      if (ev.pointerId !== e.pointerId) return; // pas notre doigt
      outil.removeEventListener('pointermove', suivre); outil.removeEventListener('pointerup', fini); outil.removeEventListener('pointercancel', fini); // retire
      fantome.remove(); // le fantôme disparaît
      if (ev.type !== 'pointerup') return; // interrompu : rien n'est posé
      const r = byId('tb-surface').getBoundingClientRect(); // la table
      const x = ev.clientX; const y = ev.clientY + decalage; // point de dépôt
      const dessus = parcouru > 12 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom && !document.elementsFromPoint(ev.clientX, ev.clientY).some((n) => n.closest('.tb-outils, #sidebar')); // lâché sur la table
      if (dessus) { const c = versCanevas(table.vue, x - r.left, y - r.top); poserPion(c.x, c.y); } // là où on l'a lâché
      else if (parcouru <= 12) { const c = centreVu(); const n = table.objets.filter((o) => o.type === 'pion').length % 6 * 18; poserPion(c.x + n, c.y + n); } // tap : au milieu de la vue
      else showToast('Lâche le pion sur la table.', 'error'); // lâché hors de la table
    };
    outil.addEventListener('pointermove', suivre); outil.addEventListener('pointerup', fini); outil.addEventListener('pointercancel', fini); // suit, lâché, interrompu
  });
}

// ───────────── Barre d'outils : le pin à glisser ─────────────

// La carte sous un point de l'écran (identifiant), ou null.
function carteSous(x: number, y: number): string | null {
  const zone = document.elementsFromPoint(x, y).find((n) => n.classList.contains('tb-carte-img')); // image de carte la plus haute
  return zone?.closest<HTMLElement>('.tb-objet')?.dataset.id ?? null; // sa carte
}

// Un petit pin dans la barre : on le saisit, on le glisse sur une carte, on le lâche là où il doit être.
function initOutils(): void {
  const outil = byId('tb-outil-pin'); // le pin de la barre
  byId('tb-outil-tete').dataset.couleur = derniereCouleurPin; // couleur actuelle
  outil.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return; // clic gauche seulement
    e.preventDefault(); // pas de sélection
    e.stopPropagation(); // la table ne bouge pas
    outil.setPointerCapture(e.pointerId); // suit le doigt partout
    const decalage = e.pointerType === 'mouse' ? 0 : -40; // au doigt, la pointe est un peu au-dessus pour rester visible
    const fantome = el('div', 'tb-pin tb-pin-fantome'); // pin qui suit le doigt
    fantome.dataset.couleur = derniereCouleurPin; // couleur
    fantome.append(el('div', 'tb-pin-tete')); // tête
    document.body.append(fantome); // au-dessus de tout
    let cible: string | null = null; // carte survolée
    let parcouru = 0; // distance parcourue (distingue un simple tap)
    const x0 = e.clientX; const y0 = e.clientY; // départ
    const suivre = (ev: PointerEvent): void => {
      fantome.style.left = `${ev.clientX}px`; // la pointe est sous le curseur
      fantome.style.top = `${ev.clientY + decalage}px`; // idem
      parcouru = Math.max(parcouru, Math.hypot(ev.clientX - x0, ev.clientY - y0)); // distance max
      const c = carteSous(ev.clientX, ev.clientY + decalage); // carte sous la pointe
      if (c !== cible) { if (cible) vuesEl.get(cible)?.classList.remove('tb-cible'); cible = c; if (c) vuesEl.get(c)?.classList.add('tb-cible'); } // surbrillance de la carte visée
    };
    suivre(e); // première place
    const fini = (ev: PointerEvent): void => {
      if (ev.pointerId !== e.pointerId) return; // pas notre doigt
      outil.removeEventListener('pointermove', suivre); // retire
      outil.removeEventListener('pointerup', fini); // retire
      outil.removeEventListener('pointercancel', fini); // retire
      fantome.remove(); // le fantôme disparaît
      if (cible) vuesEl.get(cible)?.classList.remove('tb-cible'); // plus de surbrillance
      if (ev.type !== 'pointerup') return; // interrompu : rien n'est posé
      if (cible) { choisir(cible, false); poserPin(cible, ev.clientX, ev.clientY + decalage, e.pointerType !== 'mouse'); } // pin posé là
      else if (parcouru > 12) showToast('Lâche le pin sur une carte.', 'error'); // lâché dans le vide
      else showToast('Glisse le pin sur une carte pour le poser.', 'ok'); // simple tap : explique
    };
    outil.addEventListener('pointermove', suivre); // suit
    outil.addEventListener('pointerup', fini); // lâché
    outil.addEventListener('pointercancel', fini); // interrompu
  });
}

// ───────────── Choses de la boîte posées sur la table ─────────────

// Ce que la boîte peut déposer : la fiche d'un personnage ou une page du classeur (carnet, oracle).
export type Chose = { sorte: 'perso'; e: EntreeFiche } | { sorte: 'piece'; e: EntreePiece };

// Toutes les fiches connues, photocopies comprises (la boîte, elle, filtre les photocopies).
export function entreesPerso(): EntreeFiche[] {
  return toutesLesEntrees(brpListe(), characterListe()); // résumés
}

// Toutes les pages du classeur connues (carnets puis oracles).
export function entreesPieces(): EntreePiece[] {
  return [...carnetsListe().map(entreeCarnet), ...oraclesListe().map(entreeOracle)]; // extraits
}

// La table est-elle affichée ? (on ne peut déposer que sur une table visible)
export function tableVisible(): boolean {
  return !byId('screen-table').hidden; // écran affiché
}

// Le point (clientX, clientY) de l'écran est-il sur la table (hors tiroir) ?
export function surLaTable(clientX: number, clientY: number): boolean {
  if (!tableVisible()) return false; // table cachée
  const r = byId('tb-surface').getBoundingClientRect(); // la table
  const dessus = document.elementsFromPoint(clientX, clientY); // ce qui est sous le pointeur
  return clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom && !dessus.some((n) => n.closest('#sidebar') !== null); // sur la table, hors tiroir
}

// Éclaire la table pendant qu'on survole avec une chose.
export function eclairerTable(oui: boolean): void {
  byId('tb-surface').classList.toggle('tb-depot', oui); // contour de dépôt
}

// Pose une chose de la boîte au point (clientX, clientY) de l'écran, ou au milieu de la vue si le point est absent.
export function poserChose(c: Chose, cx?: number, cy?: number): void {
  let x = cx; let y = cy; // point du canevas
  if (x === undefined || y === undefined) { const m = centreVu(); x = m.x; y = m.y; } // au milieu de ce qu'on voit
  if (c.sorte === 'piece') {
    const deja = pieceDeja(table.objets, c.e.source, c.e.refId); // déjà posée ?
    if (deja) { choisir(deja.id); showToast(`« ${c.e.nom} » est déjà sur la table.`, 'ok'); return; } // une seule page par original
    const p = creerPiece(table.objets, x, y, c.e); // page neuve
    table.objets = [...table.objets, p]; // ajoutée
    selection = p.id; // sélectionnée
  } else if (c.e.genre === 'pnj') {
    const id = c.e.jeu === 'brp' ? brpPhotocopier(c.e.persoId) : characterPhotocopier(c.e.persoId); // photocopie : une vraie fiche indépendante
    const copie = id ? entreesPerso().find((e) => e.jeu === c.e.jeu && e.persoId === id) : undefined; // son résumé
    if (!copie) { showToast("Impossible de photocopier ce personnage.", 'error'); return; } // original disparu
    const f = creerFiche(table.objets, x, y, copie); // carte de la copie
    table.objets = [...table.objets, f]; // ajoutée
    selection = f.id; // sélectionnée
    showToast(`${copie.nom} posé sur la table.`, 'ok'); // dit le nom de la copie
  } else {
    const deja = ficheDeja(table.objets, c.e.jeu, c.e.persoId); // déjà posée ?
    if (deja) { choisir(deja.id); showToast(`${c.e.nom} est déjà sur la table.`, 'ok'); return; } // une seule carte par PJ
    const f = creerFiche(table.objets, x, y, c.e); // fiche neuve
    table.objets = [...table.objets, f]; // ajoutée
    selection = f.id; // sélectionnée
  }
  rendre(); // redessine
  sauver(); // enregistre
}

// Pose une chose lâchée au point (clientX, clientY) de l'écran (converti dans le repère du canevas).
export function poserChoseEcran(c: Chose, clientX: number, clientY: number): void {
  const r = byId('tb-surface').getBoundingClientRect(); // la table
  const p = versCanevas(table.vue, clientX - r.left, clientY - r.top); // point du dépôt
  poserChose(c, p.x, p.y); // pose là
}

// Remet à jour les résumés des fiches posées (les fiches complètes ont pu changer depuis).
function rafraichirFiches(): void {
  const avant = table.objets; // liste actuelle
  table.objets = actualiserPieces(actualiserFiches(table.objets, entreesPerso()), entreesPieces()); // résumés et extraits à jour
  if (table.objets !== avant) sauver(); // enregistre si quelque chose a changé
}

// ───────────── Grille d'hexagones et échelle ─────────────

// Ferme le panneau de la grille.
function fermerGrille(): void {
  grilleOuverte = null; // plus de panneau
  byId('tb-grille-panneau').hidden = true; // caché
}

// Ouvre le panneau de la grille d'une carte (allume la grille si elle n'a jamais été réglée).
function ouvrirGrille(carteId: string): void {
  const c = carteDe(table.objets, carteId); // carte
  if (!c) return; // inconnue
  selectionnerPin(null, null); // un seul panneau à la fois
  if (!c.grille) { table.objets = reglerGrille(table.objets, carteId, grilleDefaut()); redessinerGrille(carteId); sauver(); } // première fois : grille de départ allumée
  grilleOuverte = carteId; // ouverte
  byId('tb-grille-panneau').hidden = false; // visible
  majPanneauGrille(); // valeurs
}

// Recopie la grille de la carte ouverte dans les champs du panneau.
function majPanneauGrille(): void {
  const c = grilleOuverte ? carteDe(table.objets, grilleOuverte) : undefined; // carte
  const g = c?.grille; // sa grille
  if (!c || !g) { fermerGrille(); return; } // plus de carte
  byId<HTMLInputElement>('tb-grille-actif').checked = g.actif; // case
  byId<HTMLSelectElement>('tb-grille-orient').value = g.orientation; // orientation
  byId<HTMLInputElement>('tb-grille-km').value = String(g.km); // kilomètres
  byId<HTMLInputElement>('tb-grille-taille').value = String(Math.round(g.taille * 1000)); // taille en millièmes de la largeur
  byId<HTMLInputElement>('tb-grille-dx').value = String(Math.round(g.dx * 100)); // décalage
  byId<HTMLInputElement>('tb-grille-dy').value = String(Math.round(g.dy * 100)); // décalage
  const km = largeurKm(g); // largeur de la carte
  byId('tb-grille-info').textContent = `${echelleTexte(g)} · la carte fait environ ${Number(km.toPrecision(3))} km de large.`; // résumé
}

// Branche le panneau de la grille.
function initGrille(): void {
  const changer = (ch: Partial<NonNullable<Carte['grille']>>): void => {
    if (!grilleOuverte) return; // rien d'ouvert
    table.objets = reglerGrille(table.objets, grilleOuverte, ch); // applique
    redessinerGrille(grilleOuverte); // dessine
    const info = carteDe(table.objets, grilleOuverte)?.grille; // grille à jour
    if (info) byId('tb-grille-info').textContent = `${echelleTexte(info)} · la carte fait environ ${Number((largeurKm(info)).toPrecision(3))} km de large.`; // résumé (sans toucher aux champs en cours de frappe)
    sauver(); // enregistre
  };
  byId<HTMLInputElement>('tb-grille-actif').addEventListener('change', (e) => changer({ actif: (e.target as HTMLInputElement).checked })); // allumer / éteindre
  byId<HTMLSelectElement>('tb-grille-orient').addEventListener('change', (e) => changer({ orientation: (e.target as HTMLSelectElement).value === 'sommet' ? 'sommet' : 'plat' })); // orientation
  byId<HTMLInputElement>('tb-grille-km').addEventListener('input', (e) => { const v = Number((e.target as HTMLInputElement).value.replace(',', '.')); if (Number.isFinite(v) && v > 0) changer({ km: v }); }); // échelle
  byId<HTMLInputElement>('tb-grille-taille').addEventListener('input', (e) => changer({ taille: Math.min(TAILLE_GRILLE_MAX, Math.max(TAILLE_GRILLE_MIN, Number((e.target as HTMLInputElement).value) / 1000)) })); // taille
  byId<HTMLInputElement>('tb-grille-dx').addEventListener('input', (e) => changer({ dx: Number((e.target as HTMLInputElement).value) / 100 })); // décalage
  byId<HTMLInputElement>('tb-grille-dy').addEventListener('input', (e) => changer({ dy: Number((e.target as HTMLInputElement).value) / 100 })); // décalage
  byId('tb-grille-fermer').addEventListener('click', fermerGrille); // OK
  byId('tb-grille-ouvrir').addEventListener('click', () => { if (selection) ouvrirGrille(selection); }); // bouton « Grille » de la barre de sélection
}

// Images : choix de fichiers, glisser-déposer sur la table, collage (Ctrl + V).
function initImages(): void {
  const surface = byId('tb-surface'); // surface
  const choix = byId<HTMLInputElement>('tb-image'); // choix de fichiers caché
  byId('tb-carte').addEventListener('click', () => choix.click()); // « + Carte » ouvre le sélecteur
  choix.addEventListener('change', () => { const fs = Array.from(choix.files ?? []); choix.value = ''; if (fs.length) { const c = centreVu(); void ajouterCartes(fs, c.x, c.y); } }); // pose au centre de la vue
  const images = (dt: DataTransfer | null): File[] => Array.from(dt?.files ?? []).filter((f) => f.type.startsWith('image/') || estPdf(f)); // les images et PDF d'un transfert
  surface.addEventListener('dragover', (e) => { if (Array.from(e.dataTransfer?.items ?? []).some((i) => i.kind === 'file')) { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; } }); // accepte les fichiers
  surface.addEventListener('drop', (e) => {
    const fs = images(e.dataTransfer); // images déposées
    if (!fs.length) return; // autre chose : on laisse faire le navigateur
    e.preventDefault(); // pas d'ouverture du fichier dans l'onglet
    const r = surface.getBoundingClientRect(); // place de la surface
    const c = versCanevas(table.vue, e.clientX - r.left, e.clientY - r.top); // point du dépôt
    void ajouterCartes(fs, c.x, c.y); // pose là
  });
  document.addEventListener('paste', (e) => {
    if (byId('screen-table').hidden) return; // écran caché
    if ((e.target as HTMLElement | null)?.closest('textarea, input')) return; // on colle du texte
    const fs = images(e.clipboardData); // images collées
    if (!fs.length) return; // pas d'image
    e.preventDefault(); // on s'en charge
    const c = centreVu(); // milieu de la vue
    void ajouterCartes(fs, c.x, c.y); // pose là
  });
}

// ───────────── Tables ─────────────

// Remplit la liste déroulante des tables.
function remplirListe(): void {
  const s = byId<HTMLSelectElement>('tb-liste'); // liste
  s.replaceChildren(...tables.map((t) => { const o = el('option', undefined, t.nom || 'Sans nom'); o.value = t.id; return o; })); // une option par table
  s.value = table.id; // table ouverte
  byId<HTMLSelectElement>('tb-fond').value = fondDe(table.fond).id; // fond de la table
}

// Ouvre une table.
function ouvrir(id: string): void {
  const t = tables.find((x) => x.id === id); // table demandée
  if (!t) return; // inconnue
  if (table) sauverMaintenant(); // enregistre l'ancienne
  table = t; // nouvelle table
  oublierHistorique(); // on n'annule pas l'encre d'une autre table
  selection = null; // plus de sélection
  saveCourante(t.id); // mémorise
  remplirListe(); // liste
  placerSiNeuve(); // vue centrée si la table est neuve
  rendre(); // dessine
}

// Une table encore vierge (aucun objet, vue d'origine) est centrée sur l'origine plutôt que collée en haut à gauche.
function placerSiNeuve(): void {
  const { w, h } = taille(); // taille visible
  const v = table.vue; // vue
  if (w > 0 && !table.objets.length && v.tx === 0 && v.ty === 0 && v.zoom === 1) table.vue = centrerSur(0, 0, 1, w, h); // centre
}

// Nouvelle table.
function nouvelleTable(): void {
  const nom = window.prompt('Nom de la nouvelle table :', 'Table'); // demande le nom
  if (nom === null) return; // annulé
  const r = ajouterTable(tables, nom, Date.now()); // ajoute
  if (!r) { showToast('Trop de tables (50 au plus).', 'error'); return; } // limite
  tables = r.tables; // liste à jour
  ouvrir(r.table.id); // l'ouvre
  sauverMaintenant(); // enregistre
}

// Renomme la table ouverte.
function renommer(): void {
  const nom = window.prompt('Nouveau nom de la table :', table.nom); // demande le nom
  if (nom === null) return; // annulé
  tables = renommerTable(tables, table.id, nom, Date.now()); // renommée
  table = tables.find((t) => t.id === table.id) ?? table; // table à jour
  remplirListe(); // liste
  sauverMaintenant(); // enregistre
}

// Duplique la table ouverte.
function dupliquer(): void {
  const r = dupliquerTable(tables, table.id, Date.now()); // copie
  if (!r) { showToast('Trop de tables (50 au plus).', 'error'); return; } // limite
  tables = r.tables; // liste à jour
  ouvrir(r.table.id); // l'ouvre
  sauverMaintenant(); // enregistre
  showToast(`Copie créée : ${r.table.nom}.`, 'ok'); // prévient
}

// Supprime la table ouverte (après confirmation).
function supprimer(): void {
  if (!window.confirm(`Supprimer la table « ${table.nom} » et ses ${table.objets.length} objet(s) ? C'est définitif (pense à l'exporter avant).`)) return; // refus
  const id = table.id; // table à supprimer
  const images = imagesDe(table.objets); // ses images
  tables = supprimerTable(tables, id, Date.now()); // liste sans elle
  ouvrir(tables[0].id); // ouvre la première
  sauverMaintenant(); // enregistre
  libererImages(images); // efface les images que plus aucune table n'utilise
}

// Télécharge la table ouverte en fichier JSON.
async function exporter(): Promise<void> {
  sauverMaintenant(); // le fichier reflète l'état actuel
  const images: Record<string, string> = {}; // images des cartes
  for (const id of imagesDe(table.objets)) { const d = await chargerImage(id); if (d) images[id] = d; } // lues dans la banque
  const blob = new Blob([exporterTable(table, Date.now(), images)], { type: 'application/json;charset=utf-8' }); // contenu
  const url = URL.createObjectURL(blob); // adresse temporaire
  const a = el('a'); // lien de téléchargement
  a.href = url; // adresse
  a.download = nomDeFichier(table); // nom
  document.body.append(a); // dans la page (certains navigateurs l'exigent)
  a.click(); // lance
  a.remove(); // nettoie
  window.setTimeout(() => URL.revokeObjectURL(url), 2000); // libère l'adresse
}

// Importe un fichier de table : une nouvelle table s'ajoute, rien n'est écrasé.
async function importer(fichier: File): Promise<void> {
  const lu = importerTable(await fichier.text(), Date.now()); // lecture
  if (!lu.ok) { showToast(lu.erreur, 'error'); return; } // refusé
  const banque = await banquePrete; // banque d'images
  const rangees: string[] = []; // images déjà rangées (à reprendre en cas d'échec)
  for (const [imageId, data] of Object.entries(lu.images)) {
    if (!(await banque.ecrire(imageId, data))) { await Promise.all(rangees.map((i) => banque.supprimer(i))); showToast("Stockage de l'appareil plein ou bloqué : table non importée.", 'error'); return; } // refus : on annule tout
    rangees.push(imageId); // rangée
    imagesLues.set(imageId, Promise.resolve(data)); // déjà en mémoire
  }
  const r = ajouterTable(tables, lu.table.nom, Date.now(), lu.table.id); // fait de la place avec un nom libre
  if (!r) { await Promise.all(rangees.map((i) => banque.supprimer(i))); showToast('Trop de tables (50 au plus).', 'error'); return; } // limite : on reprend les images
  const importee = { ...lu.table, nom: r.table.nom }; // table lue, sous le nom libre
  tables = r.tables.map((t) => (t.id === importee.id ? importee : t)); // met la table lue à la place de la table vide
  ouvrir(importee.id); // l'ouvre
  sauverMaintenant(); // enregistre
  showToast(`Table « ${importee.nom} » importée (${importee.objets.length} objet(s)).`, 'ok'); // prévient
}

// ───────────── Démarrage ─────────────

// Branche l'écran « Table de jeu ».
export function initTable(): void {
  tables = loadTables(); // tables enregistrées
  if (!tables.length) tables = ajouterTable([], 'Table', Date.now())!.tables; // première table
  const voulue = loadCourante(); // dernière table ouverte
  table = tables.find((t) => t.id === voulue) ?? tables[0]; // sinon la première
  remplirListe(); // liste

  // Pastilles de couleur de la barre de sélection.
  const couleurs = byId('tb-couleurs'); // zone des pastilles
  for (const c of COULEURS) {
    const b = el('button', 'tb-pastille'); // pastille
    b.type = 'button'; // pas un bouton de formulaire
    b.dataset.couleur = c; // couleur
    b.setAttribute('aria-label', `Couleur ${COULEUR_LIBELLE[c]}`); // accessibilité
    b.addEventListener('click', () => colorier(c)); // applique
    couleurs.append(b); // ajoute
  }

  // Pastilles de couleur du panneau d'un pin.
  const couleursPin = byId('tb-pin-couleurs'); // zone des pastilles
  for (const c of PIN_COULEURS) {
    const b = el('button', 'tb-pastille tb-pastille-pin'); // pastille
    b.type = 'button'; // pas un bouton de formulaire
    b.dataset.couleur = c; // couleur
    b.setAttribute('aria-label', `Couleur ${PIN_LIBELLE[c]}`); // accessibilité
    b.addEventListener('click', () => changerPinOuvert({ couleur: c })); // applique
    couleursPin.append(b); // ajoute
  }
  byId<HTMLInputElement>('tb-pin-nom').addEventListener('input', (e) => changerPinOuvert({ nom: (e.target as HTMLInputElement).value })); // nom
  byId<HTMLTextAreaElement>('tb-pin-note').addEventListener('input', (e) => changerPinOuvert({ note: (e.target as HTMLTextAreaElement).value })); // note
  byId('tb-pin-supprimer').addEventListener('click', supprimerPinOuvert); // supprime le pin
  byId('tb-pin-fermer').addEventListener('click', () => selectionnerPin(null, null)); // ferme le panneau
  byId('tb-carte-nom').addEventListener('click', renommerSelection); // renommer la carte

  byId('tb-ajouter').addEventListener('click', ajouterNote); // + Note
  byId('tb-ecriture').addEventListener('click', ajouterEcriture); // + Écriture
  byId('tb-supprimer').addEventListener('click', supprimerSelection); // supprimer la note
  byId('tb-dupliquer').addEventListener('click', dupliquerSelection); // dupliquer la note
  // Double clic / double toucher sur N'IMPORTE QUEL objet : on le cadre plein table (un second le ramène).
  // On compte nous-mêmes les appuis : la capture du pointeur par la surface détourne le dblclick du navigateur (cartes, notes).
  let appuiAvant: Appui | null = null; // appui précédent
  let avaitFocus = false; // le champ visé avait-il déjà la main au premier appui (édition en cours)
  byId('tb-surface').addEventListener('pointerdown', (e) => {
    const cible = e.target as HTMLElement; // élément réellement touché (avant la capture)
    const id = cible.closest<HTMLElement>('.tb-objet')?.dataset.id ?? null; // objet visé
    const maintenant: Appui = { t: e.timeStamp, x: e.clientX, y: e.clientY, id }; // cet appui
    const double = estDoubleToucher(appuiAvant, maintenant); // complète un double ?
    const champ = cible.closest('textarea, input, [contenteditable]'); // champ de texte visé
    const edition = !!champ && (double ? avaitFocus : document.activeElement === champ); // on édite déjà ce champ : le double clic reste celui du texte
    appuiAvant = double ? null : maintenant; // un double consomme les deux appuis
    if (!double) { avaitFocus = document.activeElement === champ && !!champ; return; } // premier appui : on retient
    if (!id || !objet(id) || edition) return; // rien à cadrer, ou texte en cours d'édition
    if (e.pointerType === 'pen') return; // le stylet écrit
    if (cible.closest('button, select, .tb-pin, .tb-coin, .tb-radial, .tb-selection, .tb-encre-barre, .tb-outils, .tb-plateau, .tb-journal, .tb-raccourcis')) return; // les commandes gardent leur geste
    if (encreAllumee() && cible.closest('.tb-encre-zone')) return; // l'encre est allumée : la souris écrit
    window.setTimeout(() => zoomerDans(id), 0); // après les gestes déjà branchés sur cet appui
  }, true);
  byId('tb-tout').addEventListener('click', () => { const { w, h } = taille(); table.vue = toutVoir(table.objets, w, h); appliquerVue(); sauver(); }); // tout voir
  byId('tb-zoom').addEventListener('click', () => { const { w, h } = taille(); const c = versCanevas(table.vue, w / 2, h / 2); table.vue = centrerSur(c.x, c.y, 1, w, h); appliquerVue(); sauver(); }); // retour à 100 %
  byId<HTMLSelectElement>('tb-liste').addEventListener('change', (e) => ouvrir((e.target as HTMLSelectElement).value)); // change de table
  const choixFond = byId<HTMLSelectElement>('tb-fond'); // liste des fonds
  choixFond.replaceChildren(...FONDS.map((f) => { const o = el('option', undefined, f.nom); o.value = f.id; return o; })); // une option par fond
  choixFond.addEventListener('change', () => { table.fond = choixFond.value; appliquerVue(); sauver(); }); // change le fond
  byId('tb-nouvelle').addEventListener('click', nouvelleTable); // nouvelle table
  byId('tb-renommer').addEventListener('click', renommer); // renommer
  byId('tb-dupliquer-table').addEventListener('click', dupliquer); // dupliquer la table
  byId('tb-supprimer-table').addEventListener('click', supprimer); // supprimer la table
  byId('tb-exporter').addEventListener('click', () => { void exporter(); }); // exporter
  const fichier = byId<HTMLInputElement>('tb-fichier'); // choix de fichier caché
  byId('tb-importer').addEventListener('click', () => fichier.click()); // ouvre le sélecteur
  fichier.addEventListener('change', () => { const f = fichier.files?.[0]; fichier.value = ''; if (f) void importer(f); }); // importe

  const menuTables = document.querySelector<HTMLDetailsElement>('.tb-tables'); // menu Tables
  menuTables?.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('.tb-tables-menu button')) menuTables.open = false; }); // se referme après un choix
  byId('tb-surface').addEventListener('pointerdown', () => { if (menuTables) menuTables.open = false; }); // et quand on touche la table

  initEncre({ surface: byId('tb-surface'), objets: () => table.objets, remplacer: (o) => { table.objets = o; }, element: (id) => vuesEl.get(id), choisir: (id, devant) => choisir(id, devant), sauver }); // encre (avant les autres gestes : le stylet passe en premier)
  const lacher = initGestesFond(); // gestes sur le fond
  initAppuiLong(lacher); // appui long : menu radial
  initOutils(); // barre d'outils : pin à glisser
  initOutilPion(); // barre d'outils : pion à glisser
  initOutilDes(); // barre d'outils : dés à glisser
  initPlateauDes(); // plateau de dés et journal des jets
  initLanceurDes(); // fenêtre « Quels dés lancer ? »
  initGrille(); // panneau de la grille
  initGestesObjets(); // gestes sur les objets
  initImages(); // images : fichier, glisser-déposer, collage

  // Clavier : Suppr efface la note sélectionnée (hors zone de texte), Échap désélectionne.
  document.addEventListener('keydown', (e) => {
    if (byId('screen-table').hidden) return; // écran caché
    const dansTexte = (e.target as HTMLElement | null)?.closest('textarea, input, select') !== null; // on écrit
    if (e.key === 'Escape' && dansTexte && (e.target as HTMLElement).tagName === 'TEXTAREA') { (e.target as HTMLElement).blur(); return; } // Échap quitte la saisie
    if (dansTexte) return; // pas de raccourci pendant la saisie
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); if (pinSel) supprimerPinOuvert(); else supprimerSelection(); } // supprime le pin ouvert, sinon l'objet
    else if (e.key === 'Escape') { if (radialOuvert()) fermerRadial(); else if (deplacementArme) desarmerDeplacement(); else if (grilleOuverte) fermerGrille(); else if (pinSel) selectionnerPin(null, null); else choisir(null); } // Échap : ferme le menu, le déplacement, la grille, le pin, puis désélectionne
  });

  // Une fenêtre redimensionnée ou un écran qui s'affiche : on remet la vue au propre.
  new ResizeObserver(() => { if (!byId('screen-table').hidden) appliquerVue(); }).observe(byId('tb-surface')); // suit la taille
  window.addEventListener('pagehide', sauverMaintenant); // enregistre en quittant
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') sauverMaintenant(); }); // et en passant en arrière-plan

  onScreenShown('table', () => { placerSiNeuve(); table.vue = borner(table.vue); rafraichirFiches(); rendre(); }); // à l'affichage : centre une table neuve et dessine
}
