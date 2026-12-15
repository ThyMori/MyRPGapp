// Écran « Table de jeu » : un canevas infini où l'on pose des notes collantes (phase 1) et des cartes avec des pins (phase 2).
// Glisser le fond déplace la vue, la molette ou le pincement zooment. Tout est gardé sur l'appareil (les tables dans le stockage
// local, les images des cartes dans IndexedDB) ; une table s'exporte et s'importe en fichier JSON, images comprises.
// La logique (vue, objets, cartes, remise en ordre, fichier) est dans src/table/ ; ici il n'y a que le dessin et les gestes.
import { loadCourante, loadTables, saveCourante, saveTables } from '../state/table'; // mémoire locale
import { COULEURS, MAX_CARTES, MAX_NOM_PIN, PIN_COULEURS, nouvelId, type Carte, type CouleurNote, type CouleurPin, type ObjetTable, type Pin, type TableJeu } from '../table/model'; // modèle
import { ajouterPin, carteDe, creerCarte, modifierPin, placerPin, renommerCarte, retirerPin } from '../table/cartes'; // cartes et pins
import { imagesDe, imagesLibres, type BanqueImages } from '../table/images'; // images des cartes
import { ouvrirBanque } from '../state/images'; // banque d'images (IndexedDB)
import { reduireImage } from '../ui/imageReduite'; // réduction des images
import { creerNote, deplacer, dupliquerObjet, ecrire, mettreDevant, ordreDeDessin, recolorer, redimensionner, retirer } from '../table/objets'; // objets
import { exporterTable, importerTable, nomDeFichier } from '../table/fichier'; // fichier
import { ajouterTable, dupliquerTable, renommerTable, supprimerTable } from '../table/tables'; // liste des tables
import { borner, centrerSur, deplacer as glisser, facteurMolette, pasDeGrille, pincer, toutVoir, versCanevas, zoomerAutour, type Pt } from '../table/vue'; // vue
import { byId } from '../ui/dom'; // éléments
import { onScreenShown } from '../ui/nav'; // navigation
import { showToast } from '../ui/toast'; // messages

let tables: TableJeu[] = []; // toutes les tables
let table: TableJeu; // table ouverte
let selection: string | null = null; // identifiant de l'objet sélectionné
let vuesEl = new Map<string, HTMLElement>(); // éléments dessinés, par identifiant d'objet
let minuteurSauvegarde: number | undefined; // sauvegarde différée
let alerteStockage = false; // le message « stockage plein » a déjà été montré
let banquePrete: Promise<BanqueImages> = ouvrirBanque(); // banque d'images (s'ouvre au chargement)
let banqueAvertie = false; // le message « images non durables » a déjà été montré
const imagesLues = new Map<string, Promise<string | undefined>>(); // images déjà demandées à la banque, par identifiant
let modePin = false; // vrai : le prochain toucher sur la carte sélectionnée y pose un pin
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
  for (const p of o.pins) zone.append(fabriquerPin(p)); // pins
  void chargerImage(o.imageId).then((d) => {
    if (d) img.src = d; // image trouvée
    else { zone.classList.add('tb-carte-absente'); img.remove(); zone.prepend(el('p', 'tb-carte-manque', "Image absente : elle n'est pas sur cet appareil (table importée sans ses images ?). Les pins sont gardés.")); } // image perdue
  });
  e.append(zone, el('div', 'tb-coin')); // image et coin de redimensionnement
}

// Fabrique l'élément d'un objet : poignée (en haut), contenu selon le type, coin pour redimensionner.
function fabriquer(o: ObjetTable): HTMLElement {
  const e = el('div', 'tb-objet'); // objet
  e.dataset.id = o.id; // identifiant
  e.append(el('div', 'tb-tete')); // poignée pour déplacer
  if (o.type === 'sticky') {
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
  byId('tb-pin-poser').hidden = !carte; // bouton « Poser un pin »
  byId('tb-carte-nom').hidden = !carte; // bouton « Renommer »
  if (!carte) modePin = false; // le mode pin ne vit que sur une carte sélectionnée
  byId('tb-pin-poser').setAttribute('aria-pressed', String(modePin)); // état du bouton
  byId('tb-pin-poser').textContent = modePin ? 'Touche la carte…' : 'Poser un pin'; // consigne
  byId('tb-surface').classList.toggle('tb-pose-pin', modePin); // curseur en croix sur la carte
  for (const [id, e] of vuesEl) e.classList.toggle('tb-pose', modePin && id === selection); // la carte visée
}

// Sélectionne un objet et le met dessus.
function choisir(id: string | null, devant: boolean = true): void {
  if (id !== selection) { modePin = false; pinSel = null; majPanneauPin(false); } // changer d'objet ferme le mode pin et le panneau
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

// Ajoute plusieurs images (choix de fichiers, glisser-déposer, collage), un peu décalées pour qu'on les distingue.
async function ajouterCartes(fichiers: File[], cx: number, cy: number): Promise<void> {
  let n = 0; // cartes posées
  for (const f of fichiers.slice(0, 10)) if (await ajouterCarte(f, cx + n * 40, cy + n * 40)) n++; // une par une
  if (n) showToast(n === 1 ? 'Carte posée sur la table.' : `${n} cartes posées sur la table.`, 'ok'); // résultat
}

// Le point du canevas au milieu de ce qu'on voit.
function centreVu(): { x: number; y: number } {
  const { w, h } = taille(); // surface visible
  return versCanevas(table.vue, (w || 600) / 2, (h || 400) / 2); // centre, en unités du canevas
}

// Active ou coupe le mode « poser un pin ».
function basculerModePin(): void {
  if (!selection || objet(selection)?.type !== 'carte') return; // il faut une carte
  modePin = !modePin; // bascule
  pinSel = null; // ferme le panneau
  majPanneauPin(false); // panneau
  majSelection(); // bouton et curseur
}

// Pose un pin sur la carte sélectionnée au point de l'écran (clientX, clientY), puis ouvre son panneau.
function poserPin(carteId: string, clientX: number, clientY: number, auDoigt: boolean): void {
  const zone = vuesEl.get(carteId)?.querySelector<HTMLElement>('.tb-carte-img'); // zone de l'image
  if (!zone) return; // pas affichée
  const r = zone.getBoundingClientRect(); // sa place à l'écran
  if (r.width < 1 || r.height < 1) return; // invisible
  const couleur = derniereCouleurPin; // couleur de la dernière fois
  const res = ajouterPin(table.objets, carteId, (clientX - r.left) / r.width, (clientY - r.top) / r.height, couleur); // pin neuf
  if (!res) { showToast('Trop de pins sur cette carte (200 au plus).', 'error'); return; } // limite
  table.objets = res.objets; // ajouté
  modePin = false; // un pin à la fois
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
  if (ch.couleur && p) { derniereCouleurPin = p.couleur; majPanneauPin(false); } // couleur retenue pour les pins neufs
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
  const important = o.type === 'inconnu' || o.type === 'carte' || (o.type === 'sticky' && o.texte.trim() !== ''); // il y a quelque chose à perdre
  const question = o.type === 'inconnu' ? 'Supprimer cet objet ? Ta version de l\'app ne sait pas le recréer.' : o.type === 'carte' ? `Supprimer la carte « ${o.nom || 'sans nom'} » et ses ${o.pins.length} pin(s) ? L'image sera effacée de l'appareil (pense à exporter la table avant).` : 'Supprimer cette note ?'; // texte de la question
  if (important && !window.confirm(question)) return; // refus
  table.objets = retirer(table.objets, o.id); // retirée
  if (o.type === 'carte') libererImages([o.imageId]); // son image n'a plus de raison d'être gardée (sauf copie ailleurs)
  selection = null; // plus de sélection
  rendre(); // redessine
  sauver(); // enregistre
}

// Duplique l'objet sélectionné.
function dupliquerSelection(): void {
  if (!selection) return; // rien
  const copie = dupliquerObjet(table.objets, selection); // copie
  if (!copie) return; // inconnu
  table.objets = [...table.objets, copie]; // ajoutée
  selection = copie.id; // sélectionnée
  rendre(); // redessine
  sauver(); // enregistre
}

// ───────────── Gestes ─────────────

// Gestes sur le fond : un doigt ou une souris déplace la vue, deux doigts déplacent et zooment.
function initGestesFond(): void {
  const surface = byId('tb-surface'); // surface
  const doigts = new Map<number, Pt>(); // pointeurs posés sur le fond
  let depart: { v: typeof table.vue; a: Pt; b: Pt; ida: number; idb: number } | null = null; // état du pincement
  let deplace = 0; // distance parcourue par un seul pointeur (distingue un tap d'un glissement)
  let surImage = false; // le geste a commencé sur l'image d'une carte (un tap ne désélectionne pas la carte)

  surface.addEventListener('pointerdown', (e) => {
    const cible = e.target as HTMLElement; // élément touché
    const imageCarte = cible.closest('.tb-carte-img') !== null && cible.closest('.tb-pin') === null; // l'image d'une carte (hors pins) : on y déplace la vue, comme sur le fond
    const surObjet = cible.closest('.tb-objet') !== null && !imageCarte; // le doigt est sur une note, une poignée ou un pin
    if (cible.closest('.tb-selection, .tb-pin-panneau')) return; // la barre de sélection et le panneau du pin gèrent leurs boutons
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
}

// Gestes sur les objets (délégués au canevas) : déplacer par la poignée, redimensionner par le coin, déplacer un pin, poser un pin, sélectionner au toucher.
function initGestesObjets(): void {
  const monde = byId('tb-monde'); // canevas
  type Geste = { mode: 'deplacer' | 'taille' | 'pin' | 'poser'; id: string; x: number; y: number; pointeur: number; moved: number; pinId?: string; x0: number; y0: number; px0: number; py0: number; doigt: boolean }; // geste en cours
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
    else if (modePin && o?.type === 'carte' && id === selection && cible.closest('.tb-carte-img')) mode = 'poser'; // pose d'un pin
    choisir(id, mode === 'taille' || mode === 'deplacer'); // sélectionne ; seule une poignée met la carte devant (toucher l'image pour se déplacer ne doit pas la faire passer sur les notes)
    if (!mode) return; // le texte : la zone de texte gère (curseur, sélection) ; l'image : le fond déplace la vue
    e.preventDefault(); // pas de sélection de texte pendant le geste
    e.stopPropagation(); // le fond ne doit pas bouger
    (document.activeElement as HTMLElement | null)?.blur?.(); // ferme le clavier
    cible.setPointerCapture(e.pointerId); // suit le pointeur
    geste = { mode, id, x: e.clientX, y: e.clientY, pointeur: e.pointerId, moved: 0, pinId: pin?.id, x0: e.clientX, y0: e.clientY, px0: pin?.x ?? 0, py0: pin?.y ?? 0, doigt: e.pointerType !== 'mouse' }; // départ
  });

  monde.addEventListener('pointermove', (e) => {
    if (!geste || e.pointerId !== geste.pointeur) return; // pas notre geste
    geste.moved += Math.abs(e.clientX - geste.x) + Math.abs(e.clientY - geste.y); // distance parcourue
    const dx = (e.clientX - geste.x) / table.vue.zoom; // déplacement en unités du canevas
    const dy = (e.clientY - geste.y) / table.vue.zoom; // idem
    geste.x = e.clientX; // nouvelle référence
    geste.y = e.clientY; // idem
    if (geste.mode === 'poser') return; // un simple toucher : rien à bouger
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
    table.objets = geste.mode === 'deplacer' ? deplacer(table.objets, geste.id, dx, dy) : redimensionner(table.objets, geste.id, dx, dy); // applique
    const o = objet(geste.id); // objet modifié
    const el0 = vuesEl.get(geste.id); // élément
    if (o && el0) placer(el0, o); // met à jour sans tout redessiner
    sauver(); // enregistre
  });

  const fin = (e: PointerEvent) => {
    if (!geste || e.pointerId !== geste.pointeur) return; // pas notre geste
    const g = geste; // geste terminé
    geste = null; // libre
    if (e.type !== 'pointerup' || g.moved >= 6) return; // interrompu ou glissé : rien de plus
    if (g.mode === 'poser') poserPin(g.id, e.clientX, e.clientY, g.doigt); // tap en mode pin : pose le pin
    else if (g.mode === 'pin' && g.pinId) selectionnerPin(g.id, g.pinId); // tap sur un pin : ouvre son panneau
  };
  monde.addEventListener('pointerup', fin); // fin
  monde.addEventListener('pointercancel', fin); // interrompu
}

// Images : choix de fichiers, glisser-déposer sur la table, collage (Ctrl + V).
function initImages(): void {
  const surface = byId('tb-surface'); // surface
  const choix = byId<HTMLInputElement>('tb-image'); // choix de fichiers caché
  byId('tb-carte').addEventListener('click', () => choix.click()); // « + Carte » ouvre le sélecteur
  choix.addEventListener('change', () => { const fs = Array.from(choix.files ?? []); choix.value = ''; if (fs.length) { const c = centreVu(); void ajouterCartes(fs, c.x, c.y); } }); // pose au centre de la vue
  const images = (dt: DataTransfer | null): File[] => Array.from(dt?.files ?? []).filter((f) => f.type.startsWith('image/')); // les images d'un transfert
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
}

// Ouvre une table.
function ouvrir(id: string): void {
  const t = tables.find((x) => x.id === id); // table demandée
  if (!t) return; // inconnue
  if (table) sauverMaintenant(); // enregistre l'ancienne
  table = t; // nouvelle table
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
  byId('tb-pin-poser').addEventListener('click', basculerModePin); // mode « poser un pin »
  byId('tb-carte-nom').addEventListener('click', renommerSelection); // renommer la carte

  byId('tb-ajouter').addEventListener('click', ajouterNote); // + Note
  byId('tb-supprimer').addEventListener('click', supprimerSelection); // supprimer la note
  byId('tb-dupliquer').addEventListener('click', dupliquerSelection); // dupliquer la note
  byId('tb-tout').addEventListener('click', () => { const { w, h } = taille(); table.vue = toutVoir(table.objets, w, h); appliquerVue(); sauver(); }); // tout voir
  byId('tb-zoom').addEventListener('click', () => { const { w, h } = taille(); const c = versCanevas(table.vue, w / 2, h / 2); table.vue = centrerSur(c.x, c.y, 1, w, h); appliquerVue(); sauver(); }); // retour à 100 %
  byId<HTMLSelectElement>('tb-liste').addEventListener('change', (e) => ouvrir((e.target as HTMLSelectElement).value)); // change de table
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

  initGestesFond(); // gestes sur le fond
  initGestesObjets(); // gestes sur les objets
  initImages(); // images : fichier, glisser-déposer, collage

  // Clavier : Suppr efface la note sélectionnée (hors zone de texte), Échap désélectionne.
  document.addEventListener('keydown', (e) => {
    if (byId('screen-table').hidden) return; // écran caché
    const dansTexte = (e.target as HTMLElement | null)?.closest('textarea, input, select') !== null; // on écrit
    if (e.key === 'Escape' && dansTexte && (e.target as HTMLElement).tagName === 'TEXTAREA') { (e.target as HTMLElement).blur(); return; } // Échap quitte la saisie
    if (dansTexte) return; // pas de raccourci pendant la saisie
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); if (pinSel) supprimerPinOuvert(); else supprimerSelection(); } // supprime le pin ouvert, sinon l'objet
    else if (e.key === 'Escape') { if (pinSel) selectionnerPin(null, null); else if (modePin) basculerModePin(); else choisir(null); } // Échap : ferme le pin, puis le mode pin, puis désélectionne
  });

  // Une fenêtre redimensionnée ou un écran qui s'affiche : on remet la vue au propre.
  new ResizeObserver(() => { if (!byId('screen-table').hidden) appliquerVue(); }).observe(byId('tb-surface')); // suit la taille
  window.addEventListener('pagehide', sauverMaintenant); // enregistre en quittant
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') sauverMaintenant(); }); // et en passant en arrière-plan

  onScreenShown('table', () => { placerSiNeuve(); table.vue = borner(table.vue); rendre(); }); // à l'affichage : centre une table neuve et dessine
}
