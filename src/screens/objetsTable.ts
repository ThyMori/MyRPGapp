// Les cartes posées sur la table : dessin, menu radial (appui long), puis édition (déplacement, redimensionnement, rognage).
// Une carte est VERROUILLÉE par défaut : la toucher ou la glisser déplace la table. Seul l'appui long (menu radial › Placer) l'édite.
// Les données (src/table/objets.ts) sont pures ; ici, uniquement le DOM et les gestes.
import { ouvrirBanque } from '../state/images'; // banque d'images
import { estImageSure, type BanqueImages } from '../table/images'; // contrôle des images
import { cheminHexagones, type GrilleCarte } from '../table/grilleCarte'; // grille d'hexagones
import {
  changerOrdre, deplacerObjet, hauteur, majGrille, pincerObjet, poserCarte, redimensionner, retirerObjet, retirerParImages, rogner, sansRogne,
  tailleOrigine, type Bord, type Coin, type ObjetCarte,
} from '../table/objets'; // données des cartes posées
import type { EtatTable } from '../table/etat'; // état de la table
import { versCanevas, type Vue } from '../table/vue'; // géométrie de la vue
import { brancherDepot, ecouter, ouvrirCarteDuVolet, type Glissee } from '../ui/pontCartes'; // glisser depuis le volet
import { ouvrirRadial, radialOuvert, type EntreeRadial } from '../ui/menuRadial'; // menu radial
import { armerAppuiLong } from '../ui/appuiLong'; // appui long
import { showToast } from '../ui/toast'; // messages
import { estVide, majDernierTrait, annulerDernier, nouveauTrait, prolongerTrait, toutCacher, toutReveler, type Brouillard, type ModeTrait, type Trait } from '../table/brouillard'; // brouillard de guerre
import { dessinerMasque, tailleMasque } from './brouillardImage'; // dessin du brouillard
import { initEcranJoueurMj, type EcranJoueurMj } from './ecranJoueurMj'; // écran joueur
import { ajouterPoint, cumuls, echelleDefinie, longueurEnTexte, longueursSegments, pointDeCarte, pointVersCanevas, retirerDernier, type PointMesure } from '../table/mesure'; // mesure de distances

const NS = 'http://www.w3.org/2000/svg'; // espace de noms SVG
const COINS: Coin[] = ['no', 'ne', 'so', 'se']; // poignées de redimensionnement
const BORDS: Bord[] = ['no', 'n', 'ne', 'e', 'se', 's', 'so', 'o']; // poignées de rognage

// Ce que la table fournit.
export interface Fournitures {
  table: HTMLElement; // zone de la table
  monde: HTMLElement; // repère du canevas
  etat: EtatTable; // état (les objets y sont)
  sauver: () => void; // sauvegarde différée
}

// Un objet dessiné.
interface Dessin {
  el: HTMLElement; // conteneur (position et taille)
  clip: HTMLElement; // zone visible (rognée)
  img: HTMLImageElement; // image
  ombre: HTMLImageElement; // image entière pâle (visible pendant le rognage)
  svg: SVGSVGElement; // calque de la grille
  chemin: SVGPathElement; // hexagones
  imageId: string; // image chargée
  cleGrille: string; // grille dessinée (pour ne pas recalculer)
  fog: HTMLCanvasElement; // calque du brouillard (grisé pour le MJ)
  fogRef: Brouillard | undefined | null; // brouillard dessiné (null = jamais dessiné)
}

// Ce que rend le module.
export interface ObjetsTable {
  redessiner: () => void; // la vue a changé : replace les poignées
  deselectionner: () => void; // clic dans le vide
  ecranJoueur: EcranJoueurMj; // seconde fenêtre pour les joueurs
}

// Branche les cartes posées.
export function initObjets(f: Fournitures): ObjetsTable {
  const { table, monde, etat } = f; // raccourcis
  const dessins = new Map<string, Dessin>(); // id → dessin
  const images = new Map<string, Promise<string | undefined>>(); // images lues (cache)
  let banque: Promise<BanqueImages> | undefined; // banque ouverte une fois
  let choisi: string | null = null; // carte en édition (null = toutes verrouillées)
  let rognage = false; // mode rognage ?
  let mesureId: string | null = null; // carte sur laquelle on mesure « à la volée » (null = pas de mesure)
  let mesure: PointMesure[] = []; // points posés, en largeurs de l'image (pas enregistrés)
  let caviarId: string | null = null; // carte sur laquelle on passe le pinceau « Caviar » (null = pas de pinceau)
  let caviarMode: ModeTrait = 'cacher'; // le pinceau cache ou révèle
  let caviarPx = 30; // rayon du pinceau à l'écran, en pixels

  // Calque des poignées, en pixels d'écran (il ne grossit pas avec le zoom).
  const calque = document.createElement('div'); // calque
  calque.className = 'objet-calque'; // style
  table.append(calque); // dans la table
  const cadre = document.createElement('div'); // cadre de sélection
  cadre.className = 'objet-cadre'; // style
  calque.append(cadre); // ajoute

  // Calque de la mesure (en pixels d'écran) : ligne brisée, points, étiquettes ; et barre d'outils.
  const calqueMesure = document.createElement('div'); // calque
  calqueMesure.className = 'mesure-etiquettes'; // même emprise que dans la vue en grand
  calqueMesure.style.zIndex = '6'; // au-dessus des poignées
  const svgMesure = document.createElementNS(NS, 'svg'); // dessin
  svgMesure.setAttribute('class', 'mesure-svg'); // style
  const ligneMesure = document.createElementNS(NS, 'polyline'); // ligne brisée
  ligneMesure.setAttribute('fill', 'none'); // pas de remplissage
  ligneMesure.setAttribute('class', 'mesure-ligne'); // style
  ligneMesure.setAttribute('stroke-linejoin', 'round'); // coins arrondis
  const pointsMesure = document.createElementNS(NS, 'path'); // un rond par point
  pointsMesure.setAttribute('fill', 'none'); // pas de remplissage
  pointsMesure.setAttribute('class', 'mesure-points'); // style
  pointsMesure.setAttribute('stroke-linecap', 'round'); // bouts ronds
  svgMesure.append(ligneMesure, pointsMesure); // assemble
  const etiquettes = document.createElement('div'); // étiquettes de distance
  etiquettes.className = 'mesure-etiquettes'; // style
  calqueMesure.append(svgMesure, etiquettes); // calque complet
  calqueMesure.hidden = true; // caché hors mesure
  table.append(calqueMesure); // dans la table
  const barre = document.createElement('div'); // barre d'outils de la mesure
  barre.className = 'mesure-volee'; // style
  const bouton = (t: string, f2: () => void): HTMLButtonElement => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn mesure-bouton'; b.textContent = t; b.addEventListener('click', f2); return b; }; // bouton
  const total = document.createElement('span'); // « Total : 42 km »
  total.className = 'mesure-total'; // style
  const btnRetour = bouton('Annuler le dernier point', () => { mesure = retirerDernier(mesure); dessinerMesure(); }); // retire le dernier
  const btnEffacer = bouton('Effacer', () => { mesure = []; dessinerMesure(); }); // vide
  const btnFin = bouton('Terminer', () => finirMesure()); // quitte
  barre.append(total, btnRetour, btnEffacer, btnFin); // assemble
  barre.hidden = true; // cachée hors mesure
  barre.addEventListener('pointerdown', (e) => e.stopPropagation()); // la table ne déplace pas sa vue sous la barre
  table.append(barre); // dans la table

  // Quitte la mesure.
  function finirMesure(): void { mesureId = null; mesure = []; dessinerMesure(); }
  // Redessine la mesure d'après la vue et la carte.
  function dessinerMesure(): void {
    const o = trouver(mesureId); // la carte mesurée
    const g = o?.grille; // sa grille (= l'échelle)
    if (mesureId !== null && (!o || !echelleDefinie(g))) { mesureId = null; mesure = []; } // carte retirée ou échelle perdue
    const actif = mesureId !== null && o !== undefined && echelleDefinie(g); // mesure en cours ?
    calqueMesure.hidden = !actif; barre.hidden = !actif; // montre ou cache
    table.classList.toggle('mesure-volee-active', actif); // curseur
    if (!actif || !o || !g) return; // rien à dessiner
    const v = vue(); // vue
    const ecran = mesure.map((q) => { const c = pointVersCanevas(o, q); return { x: v.tx + c.x * v.zoom, y: v.ty + c.y * v.zoom }; }); // points à l'écran
    ligneMesure.setAttribute('points', ecran.map((q) => `${q.x},${q.y}`).join(' ')); // ligne
    pointsMesure.setAttribute('d', ecran.map((q) => `M${q.x} ${q.y}L${q.x} ${q.y}`).join('')); // points
    etiquettes.replaceChildren(); // vide
    const seg = longueursSegments(mesure); // longueurs
    const cum = cumuls(mesure); // cumuls
    const poser = (t: string, q: { x: number; y: number }, classe: string): void => { const e = document.createElement('span'); e.className = classe; e.textContent = t; e.style.left = `${q.x}px`; e.style.top = `${q.y}px`; etiquettes.append(e); }; // étiquette
    if (mesure.length > 2) seg.forEach((l, i) => poser(longueurEnTexte(l, g), { x: (ecran[i].x + ecran[i + 1].x) / 2, y: (ecran[i].y + ecran[i + 1].y) / 2 }, 'mesure-etiquette')); // un segment chacun
    const fin = cum.length > 1 ? longueurEnTexte(cum[cum.length - 1], g) : ''; // distance totale
    if (fin !== '') poser(fin, ecran[ecran.length - 1], 'mesure-etiquette mesure-etiquette-total'); // total au dernier point
    total.textContent = mesure.length === 0 ? 'Touche la carte pour poser des points' : mesure.length === 1 ? 'Touche un autre point' : mesure.length > 2 ? `Total : ${fin}` : `Distance : ${fin}`; // texte de la barre
    btnRetour.hidden = mesure.length === 0; btnEffacer.hidden = mesure.length === 0; // boutons utiles seulement
  }
  // Un toucher simple (sans glisser) sur la carte mesurée pose un point ; un glisser déplace la table comme d'habitude.
  let toucheMesure: { id: number; x: number; y: number; bouge: boolean } | null = null; // toucher en cours
  table.addEventListener('pointerdown', (e) => { toucheMesure = mesureId !== null && e.isPrimary && e.button === 0 && !(e.target instanceof Element && e.target.closest('.mesure-volee')) ? { id: e.pointerId, x: e.clientX, y: e.clientY, bouge: false } : null; }, true); // début
  table.addEventListener('pointermove', (e) => { if (toucheMesure && toucheMesure.id === e.pointerId && Math.hypot(e.clientX - toucheMesure.x, e.clientY - toucheMesure.y) > 6) toucheMesure.bouge = true; }, true); // il bouge : c'est un glisser
  table.addEventListener('pointerup', (e) => {
    const t = toucheMesure; toucheMesure = null; // terminé
    const o = trouver(mesureId); // la carte mesurée
    if (!t || t.bouge || t.id !== e.pointerId || !o || radialOuvert()) return; // pas un toucher simple
    const r = table.getBoundingClientRect(); const v = vue(); // table et vue
    const q = pointDeCarte(o, (e.clientX - r.left - v.tx) / v.zoom, (e.clientY - r.top - v.ty) / v.zoom); // point sur la carte
    if (!q) return; // hors de la carte
    mesure = ajouterPoint(mesure, q); dessinerMesure(); // pose le point
  }, true); // fin

  const trouver = (id: string | null): ObjetCarte | undefined => (id === null ? undefined : etat.objets.find((o) => o.id === id)); // l'objet
  const remplacer = (n: ObjetCarte): void => { etat.objets = etat.objets.map((o) => (o.id === n.id ? n : o)); }; // met à jour un objet
  const vue = (): Vue => etat.vue; // vue courante

  // Lit l'image d'une carte dans la banque (une seule lecture par image).
  const lireImage = (imageId: string): Promise<string | undefined> => {
    let p = images.get(imageId); // déjà demandée ?
    if (!p) { banque ??= ouvrirBanque(); p = banque.then((b) => b.lire(imageId)).catch(() => undefined); images.set(imageId, p); } // lecture
    return p; // promesse
  };

  // Crée le dessin d'un objet.
  const creer = (o: ObjetCarte): Dessin => {
    const el = document.createElement('div'); // conteneur
    el.className = 'objet-carte'; // style
    el.dataset.objetId = o.id; // pour le double-clic de la table
    const ombre = document.createElement('img'); // image entière pâle
    ombre.className = 'objet-ombre'; // style
    ombre.draggable = false; // pas de glisser natif
    ombre.alt = ''; // décoratif
    const clip = document.createElement('div'); // zone visible
    clip.className = 'objet-clip'; // style
    const img = document.createElement('img'); // image
    img.className = 'objet-img'; // style
    img.draggable = false; // pas de glisser natif
    img.alt = o.nom; // texte alternatif
    const svg = document.createElementNS(NS, 'svg'); // grille
    svg.setAttribute('class', 'objet-grille'); // style
    svg.setAttribute('preserveAspectRatio', 'none'); // remplit la zone
    const chemin = document.createElementNS(NS, 'path'); // hexagones
    chemin.setAttribute('fill', 'none'); // traits seuls
    chemin.setAttribute('vector-effect', 'non-scaling-stroke'); // trait de même épaisseur à tout zoom
    chemin.setAttribute('stroke-linejoin', 'round'); // coins arrondis
    svg.append(chemin); // dans le calque
    const fog = document.createElement('canvas'); // brouillard de guerre
    fog.className = 'objet-brouillard'; // style : noir, grisé pour le MJ
    clip.append(img, fog, svg); // image + brouillard + grille
    el.append(ombre, clip); // assemble
    monde.append(el); // sur la table
    const d: Dessin = { el, clip, img, ombre, svg, chemin, imageId: '', cleGrille: '', fog, fogRef: null }; // dessin
    brancherGestes(o.id, el); // gestes sur la carte
    return d; // prêt
  };

  // Met le dessin d'un objet d'accord avec ses données.
  const dessiner = (o: ObjetCarte): void => {
    const d = dessins.get(o.id) ?? creer(o); // dessin (créé si besoin)
    dessins.set(o.id, d); // retenu
    const h = hauteur(o); // hauteur affichée
    const r = o.rogne; // cadre visible
    const k = o.w / r.w; // largeur de l'image entière
    const kh = h / r.h; // hauteur de l'image entière
    d.el.style.cssText = `left:${o.x}px;top:${o.y}px;width:${o.w}px;height:${h}px;z-index:${o.z}`; // place (le repère du monde est déjà zoomé)
    const geo = `width:${k}px;height:${kh}px;left:${-r.x * k}px;top:${-r.y * kh}px`; // image entière, décalée pour montrer le cadre
    d.img.style.cssText = geo; // image
    d.ombre.style.cssText = geo; // ombre au même endroit
    d.ombre.hidden = !(rognage && o.id === choisi); // pâle seulement pendant le rognage de cet objet
    d.el.classList.toggle('en-rognage', rognage && o.id === choisi); // marque
    d.el.classList.toggle('en-edition', o.id === choisi); // la carte en édition seule réagit au doigt
    d.el.classList.toggle('envoye-joueur', o.joueur === true); // marque : visible sur l'écran joueur
    const mm = tailleMasque(o.iw, o.ih); // taille du masque
    d.fog.style.cssText = geo; // même place que l'image
    d.fog.hidden = estVide(o.brouillard); // rien de caché : pas de calque
    if (d.fogRef !== o.brouillard || d.fog.width !== mm.w || d.fog.height !== mm.h) { // le brouillard a changé
      d.fogRef = o.brouillard; d.fog.width = mm.w; d.fog.height = mm.h; // retenu
      const cx = d.fog.getContext('2d'); if (cx) dessinerMasque(cx, mm.w, mm.h, o.brouillard); // redessine
    }
    if (d.imageId !== o.imageId) { // nouvelle image
      d.imageId = o.imageId; // retenue
      d.el.classList.remove('manquante'); // on réessaie
      void lireImage(o.imageId).then((src) => {
        if (d.imageId !== o.imageId) return; // l'objet a changé entre-temps
        if (estImageSure(src)) { d.img.src = src; d.ombre.src = src; } // image
        else d.el.classList.add('manquante'); // introuvable : cadre vide
      });
    }
    const ratio = o.iw / o.ih; // largeur / hauteur de l'image
    d.svg.setAttribute('viewBox', `${r.x} ${r.y / ratio} ${r.w} ${r.h / ratio}`); // la grille est rognée comme l'image
    const g: GrilleCarte | undefined = o.grille; // grille de la carte
    d.svg.style.display = g?.actif ? 'block' : 'none'; // visible si allumée
    if (g?.actif) {
      const cle = JSON.stringify([ratio, g.orientation, g.taille, g.dx, g.dy]); // ce qui change le tracé
      if (cle !== d.cleGrille) { d.cleGrille = cle; d.chemin.setAttribute('d', cheminHexagones(ratio, g)); } // recalcule le tracé seulement si besoin
      d.chemin.setAttribute('stroke', g.couleur); // couleur
      d.chemin.setAttribute('stroke-opacity', String(g.opacite)); // opacité
      d.chemin.setAttribute('stroke-width', String(g.epaisseur)); // épaisseur
    }
  };

  // Dessine tout, retire les dessins orphelins, place la sélection.
  const synchroniser = (): void => {
    const ids = new Set(etat.objets.map((o) => o.id)); // objets existants
    for (const [id, d] of dessins) if (!ids.has(id)) { d.el.remove(); dessins.delete(id); } // dessins sans objet
    for (const o of etat.objets) dessiner(o); // les autres
    if (choisi !== null && !ids.has(choisi)) { choisi = null; rognage = false; } // la sélection a disparu
    if (caviarId !== null && !ids.has(caviarId)) finirCaviar(); // la carte au pinceau a disparu
    for (const o of etat.objets) if (o.joueur) joueur.republier(o.id); // l'écran joueur suit les changements
    joueur.republierJetons(); // et les jetons posés dessus
    placer(); // poignées
    dessinerMesure(); // la mesure suit (carte retirée, grille changée)
  };

  // Retire l'objet choisi de la table.
  const retirer = (): void => {
    if (!choisi) return; // rien de choisi
    joueur.retirer(choisi); // plus sur l'écran joueur
    etat.objets = retirerObjet(etat.objets, choisi); // sans lui
    choisi = null; rognage = false; // plus de sélection
    modifie(); // dessine et sauve
  };
  // Après un changement des données : redessine et sauvegarde.
  const modifie = (): void => { synchroniser(); f.sauver(); };
  // Écran joueur : seconde fenêtre qui reçoit des copies masquées des cartes envoyées.
  const joueur = initEcranJoueurMj({ etat, lire: lireImage, surChangement: modifie });

  // ---- Pinceau « Caviar » : cacher ou révéler une partie de la carte (brouillard de guerre), en direct sur l'écran joueur ----
  const barreCaviar = document.createElement('div'); // barre d'outils du pinceau
  barreCaviar.className = 'mesure-volee caviar-barre'; // même emplacement que la barre de mesure
  const btnCacher = bouton('Cacher', () => { caviarMode = 'cacher'; majBarreCaviar(); }); // le pinceau noircit
  const btnReveler = bouton('Révéler', () => { caviarMode = 'reveler'; majBarreCaviar(); }); // le pinceau efface le noir
  const taille = document.createElement('input'); // taille du pinceau
  taille.type = 'range'; taille.min = '6'; taille.max = '160'; taille.value = String(caviarPx); // de 6 à 160 pixels
  taille.setAttribute('aria-label', 'Taille du pinceau'); // accessibilité
  taille.addEventListener('input', () => { caviarPx = Number(taille.value); }); // nouvelle taille
  const changerBrouillard = (b: Brouillard | undefined): void => { // remplace le brouillard de la carte
    const o = trouver(caviarId); if (!o) return; // plus de carte
    const { brouillard: _b, ...reste } = o; // sans l'ancien brouillard
    remplacer(b && !(b.base === 'clair' && b.traits.length === 0) ? { ...reste, brouillard: b } : reste); modifie(); // met à jour
  };
  barreCaviar.append(
    btnCacher, btnReveler, taille,
    bouton('Tout cacher', () => changerBrouillard(toutCacher())),
    bouton('Tout révéler', () => changerBrouillard(toutReveler())),
    bouton('Annuler le trait', () => changerBrouillard(annulerDernier(trouver(caviarId)?.brouillard))),
    bouton('Terminer', () => finirCaviar()),
  ); // assemble
  barreCaviar.hidden = true; // cachée hors pinceau
  barreCaviar.addEventListener('pointerdown', (e) => e.stopPropagation()); // la table ne déplace pas sa vue sous la barre
  table.append(barreCaviar); // dans la table
  const curseur = document.createElement('div'); // rond qui montre la taille du pinceau
  curseur.className = 'caviar-curseur'; curseur.hidden = true; table.append(curseur); // dans la table
  function majBarreCaviar(): void { btnCacher.classList.toggle('actif', caviarMode === 'cacher'); btnReveler.classList.toggle('actif', caviarMode === 'reveler'); } // mode en évidence
  function demarrerCaviar(id: string): void { choisi = null; rognage = false; mesureId = null; caviarId = id; barreCaviar.hidden = false; table.classList.add('caviar-actif'); majBarreCaviar(); synchroniser(); } // lance le pinceau
  function finirCaviar(): void { caviarId = null; trait = null; pointeurTrait = null; barreCaviar.hidden = true; curseur.hidden = true; table.classList.remove('caviar-actif'); } // quitte le pinceau
  let trait: Trait | null = null; // trait en cours
  let pointeurTrait: number | null = null; // doigt ou souris qui dessine
  // Point de l'écran → fractions de l'image (x : de la largeur, y : de la hauteur), ou null hors de la carte.
  const fraction = (o: ObjetCarte, e: PointerEvent): { x: number; y: number } | null => {
    const r = table.getBoundingClientRect(); const v = vue(); // table et vue
    const q = pointDeCarte(o, (e.clientX - r.left - v.tx) / v.zoom, (e.clientY - r.top - v.ty) / v.zoom); // en largeurs d'image
    return q ? { x: q.x, y: q.y * (o.iw / o.ih) } : null; // y ramené à la hauteur de l'image
  };
  // Applique le trait en cours à la carte et prévient l'écran joueur.
  const appliquerTrait = (o: ObjetCarte, t: Trait, enCours: boolean): boolean => {
    const b = majDernierTrait(o.brouillard, t, enCours); // brouillard avec le trait
    if (!b) { showToast('Trop de traits sur cette carte : utilise « Tout cacher » ou « Tout révéler » pour repartir.', 'error'); return false; } // plafond
    const n = { ...o, brouillard: b }; remplacer(n); dessiner(n); // met à jour et dessine ce seul objet
    if (n.joueur) joueur.republier(n.id); f.sauver(); // écran joueur et sauvegarde
    return true; // fait
  };
  table.addEventListener('pointerdown', (e) => {
    if (caviarId === null || e.button !== 0 || !e.isPrimary || trait) return; // pas de pinceau, mauvais bouton ou trait déjà en cours
    if (e.target instanceof Element && e.target.closest('.caviar-barre, .tb-radial')) return; // un bouton de la barre ou le menu
    const o = trouver(caviarId); if (!o) return; // plus de carte
    const p = fraction(o, e); if (!p) return; // hors de la carte : la table se déplace comme d'habitude
    e.stopImmediatePropagation(); e.preventDefault(); // la table ne bouge pas
    table.setPointerCapture(e.pointerId); pointeurTrait = e.pointerId; // on suit ce doigt
    const rayon = caviarPx / (vue().zoom * (o.w / o.rogne.w)); // rayon en fraction de la largeur de l'image
    trait = nouveauTrait(caviarMode, rayon, p.x, p.y); // premier point
    if (!appliquerTrait(o, trait, false)) { trait = null; pointeurTrait = null; } // plafond atteint
  }, true);
  table.addEventListener('pointermove', (e) => {
    if (caviarId === null) return; // pas de pinceau
    if (e.pointerType === 'mouse' || e.pointerType === 'pen') { // rond de visée
      const r = table.getBoundingClientRect(); curseur.hidden = false; // montré
      curseur.style.cssText = `left:${e.clientX - r.left}px;top:${e.clientY - r.top}px;width:${caviarPx * 2}px;height:${caviarPx * 2}px`; // place et taille
    }
    if (!trait || pointeurTrait !== e.pointerId) return; // pas en train de dessiner
    const o = trouver(caviarId); if (!o) return; // plus de carte
    const p = fraction(o, e); if (!p) return; // sorti de la carte : le trait s'arrête là
    const n = prolongerTrait(trait, p.x, p.y); if (n === trait) return; // trop près du dernier point
    trait = n; e.stopImmediatePropagation(); // trait prolongé
    if (!appliquerTrait(o, n, true)) { trait = null; pointeurTrait = null; } // plafond atteint
  }, true);
  const finTrait = (e: PointerEvent): void => { if (pointeurTrait === e.pointerId) { trait = null; pointeurTrait = null; f.sauver(); } }; // fin du trait
  table.addEventListener('pointerup', finTrait, true); table.addEventListener('pointercancel', finTrait, true); // levé ou interrompu
  table.addEventListener('pointerleave', () => { curseur.hidden = true; }); // le rond disparaît hors de la table

  // Les poignées (créées à la demande).
  const poignees = new Map<Bord, HTMLElement>(); // poignée par position
  const poignee = (b: Bord): HTMLElement => {
    let p = poignees.get(b); // existe ?
    if (p) return p; // oui
    p = document.createElement('div'); // poignée : zone de toucher de 44 px, pastille visible au centre
    p.className = `objet-poignee p-${b}`; // style et curseur
    const pastille = document.createElement('span'); // pastille visible
    p.append(pastille); // dedans
    poignees.set(b, p); // retenue
    calque.append(p); // dans le calque
    brancherPoignee(p, b); // geste
    return p; // prête
  };

  // Place le cadre et les poignées selon la carte en édition et la vue.
  function placer(): void {
    dessinerMesure(); // la mesure suit la vue
    const o = trouver(choisi); // objet choisi
    calque.hidden = !o; // rien à montrer sans sélection
    if (!o) return; // fini
    const v = vue(); // vue
    const x = v.tx + o.x * v.zoom; const y = v.ty + o.y * v.zoom; // coin haut gauche à l'écran
    const w = o.w * v.zoom; const h = hauteur(o) * v.zoom; // taille à l'écran
    cadre.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`; // cadre
    cadre.classList.toggle('rognage', rognage); // couleur différente en rognage
    const voulues = new Set<Bord>(rognage ? BORDS : COINS); // poignées à montrer
    for (const b of BORDS) {
      const p = poignee(b); // poignée
      p.hidden = !voulues.has(b); // montrée ou non
      const px = b.includes('o') ? x : b.includes('e') ? x + w : x + w / 2; // position horizontale
      const py = b.includes('n') ? y : b.includes('s') ? y + h : y + h / 2; // position verticale
      p.style.left = `${px}px`; p.style.top = `${py}px`; // place
    }
  }

  // Sélectionne un objet (met-le en évidence).
  const choisir = (id: string | null): void => {
    if (choisi === id) return; // rien ne change
    choisi = id; rognage = false; // sortie du rognage
    synchroniser(); // redessine
  };

  // Entrées du menu radial d'une carte (ce qui change selon qu'elle est déjà en édition).
  const entrees = (id: string): EntreeRadial[] => {
    const o = trouver(id); // la carte
    if (!o) return []; // disparue
    const edition = choisi === id; // déjà en édition ?
    const l: EntreeRadial[] = [];
    l.push({ libelle: 'Éditer', signe: '✎', action: () => { void ouvrirCarteDuVolet(o.carteId).then((ok) => { if (!ok) showToast("Cette carte n'est plus dans le menu Cartes.", 'error'); }); } }); // même vue en grand que le menu de gauche (nom, grille, mesure)
    if (edition) l.push({ libelle: 'Terminer', signe: '✓', action: () => choisir(null) }); // quitte le placement
    else l.push({ libelle: 'Placer', signe: '✥', action: () => choisir(id) }); // déplacer, redimensionner (poignées)
    l.push({ libelle: rognage && edition ? 'Fini' : 'Rogner', signe: '✂', action: () => { choisi = id; rognage = !(rognage && edition); synchroniser(); } }); // rognage
    if (edition && rognage && (o.rogne.w < 1 || o.rogne.h < 1)) l.push({ libelle: 'Tout l’image', signe: '▣', action: () => { remplacer(sansRogne(o)); modifie(); } }); // enlève le rognage
    l.push({ libelle: 'Mesurer', signe: '📏', action: () => { // mesure à la volée
      if (!echelleDefinie(o.grille)) { showToast("Pas d'échelle : ouvre la carte en grand et affiche la grille.", 'error'); return; } // sans échelle, pas de mesure
      choisi = null; rognage = false; mesureId = id; mesure = []; synchroniser(); // sort de l'édition et démarre
    } });
    l.push({ libelle: 'Caviar', signe: '▨', action: () => demarrerCaviar(id) }); // pinceau de brouillard
    l.push({ libelle: 'Joueur', signe: '📺', sous: [ // écran joueur
      o.joueur ? { libelle: 'Enlever', signe: '✕', action: () => joueur.retirer(id) } : { libelle: 'Envoyer', signe: '➤', action: () => joueur.envoyer(id) },
      { libelle: 'Écran', signe: '🖵', action: () => joueur.ouvrir() }, // ouvre la fenêtre joueur
      { libelle: 'Tout cacher', signe: '■', action: () => { remplacer({ ...o, brouillard: toutCacher() }); modifie(); } },
      { libelle: 'Tout révéler', signe: '□', action: () => { const { brouillard: _b, ...reste } = o; remplacer(reste); modifie(); } },
    ] });
    l.push({ libelle: '1:1', signe: '⊡', action: () => { remplacer(tailleOrigine(o)); modifie(); } }); // taille d'origine
    l.push({ libelle: 'Devant', signe: '▲', action: () => { etat.objets = changerOrdre(etat.objets, id, 'devant'); modifie(); } }); // devant
    l.push({ libelle: 'Derrière', signe: '▼', action: () => { etat.objets = changerOrdre(etat.objets, id, 'derriere'); modifie(); } }); // derrière
    l.push({ libelle: 'Retirer', signe: '🗑', danger: true, action: () => { choisi = id; retirer(); } }); // retire (la carte du menu reste)
    return l; // les boutons
  };

  // Gestes sur une carte. Verrouillée : l'événement continue vers la table (déplacement, pincement) et seul l'appui long ouvre le menu radial.
  // En édition : un doigt déplace la carte, deux doigts la redimensionnent.
  function brancherGestes(id: string, el: HTMLElement): void {
    const doigts = new Map<number, { x: number; y: number }>(); // doigts posés sur cette carte (écran), utilisés en édition
    let depart: { o: ObjetCarte; p: { x: number; y: number }; d: number } | null = null; // état au début du geste d'édition
    const pos = (e: PointerEvent): { x: number; y: number } => { const r = table.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }; // position dans la table
    const commencer = (): void => {
      const o = trouver(id); // l'objet
      if (!o) { depart = null; return; } // disparu
      const [a, b] = [...doigts.values()]; // doigts
      if (!a) { depart = null; return; } // plus aucun doigt
      depart = { o, p: a, d: b ? Math.hypot(b.x - a.x, b.y - a.y) : 0 }; // point de départ
    };
    el.addEventListener('pointerdown', (e) => {
      if (e.button === 0) armerAppuiLong(e, (x, y, pid) => ouvrirRadial(table, x, y, entrees(id), pid)); // appui long (doigt ou souris) : menu autour du doigt
      if (e.button !== 0 || choisi !== id) return; // verrouillée : la table déplace sa vue (pas de stopPropagation)
      e.stopPropagation(); // en édition : la table ne déplace pas sa vue
      el.setPointerCapture(e.pointerId); // on suit le doigt partout
      doigts.set(e.pointerId, pos(e)); // retient
      commencer(); // nouveau départ (un ou deux doigts)
    });
    el.addEventListener('contextmenu', (e) => { // clic droit (souris) ou appui long natif (Android) : menu radial
      e.preventDefault(); // pas le menu du navigateur
      if (!radialOuvert()) ouvrirRadial(table, e.clientX, e.clientY, entrees(id)); // ouvre s'il n'est pas déjà là
    });
    el.addEventListener('pointermove', (e) => {
      if (!doigts.has(e.pointerId) || !depart || choisi !== id) return; // pas enfoncé, ou carte verrouillée
      doigts.set(e.pointerId, pos(e)); // nouvelle position
      const z = vue().zoom; // zoom de la vue
      let n: ObjetCarte; // objet modifié
      if (doigts.size >= 2 && depart.d > 1) {
        const [a, b] = [...doigts.values()]; // deux doigts
        n = pincerObjet(depart.o, Math.hypot(b.x - a.x, b.y - a.y) / depart.d); // pincement : même centre
      } else {
        const [a] = [...doigts.values()]; // un doigt
        n = deplacerObjet(depart.o, (a.x - depart.p.x) / z, (a.y - depart.p.y) / z); // glisse
      }
      remplacer({ ...n, z: trouver(id)?.z ?? n.z }); // garde l'ordre actuel
      dessiner(trouver(id) ?? n); placer(); f.sauver(); // redessine seulement cet objet
    });
    const lever = (e: PointerEvent): void => {
      doigts.delete(e.pointerId); // doigt levé
      commencer(); // s'il en reste un, il reprend comme déplacement
    };
    el.addEventListener('pointerup', lever); // levé
    el.addEventListener('pointercancel', lever); // interrompu
  }

  // Geste d'une poignée : coin = redimensionner (ratio gardé), bord ou coin en rognage = rogner.
  function brancherPoignee(p: HTMLElement, b: Bord): void {
    let depart: { o: ObjetCarte; x: number; y: number } | null = null; // objet et doigt au début
    p.addEventListener('pointerdown', (e) => {
      const o = trouver(choisi); // objet choisi
      if (!o || e.button !== 0) return; // rien à faire
      e.stopPropagation(); // la table ne déplace pas sa vue
      p.setPointerCapture(e.pointerId); // on suit le doigt
      depart = { o, x: e.clientX, y: e.clientY }; // départ
    });
    p.addEventListener('pointermove', (e) => {
      if (!depart) return; // pas enfoncé
      const z = vue().zoom; // zoom
      const dx = (e.clientX - depart.x) / z; const dy = (e.clientY - depart.y) / z; // déplacement en unités du canevas
      const n = rognage ? rogner(depart.o, b, dx, dy) : redimensionner(depart.o, b as Coin, dx, dy); // calcul
      remplacer(n); dessiner(n); placer(); f.sauver(); // redessine
    });
    const fin = (): void => { depart = null; for (const o of etat.objets) if (o.joueur) joueur.republier(o.id); }; // fin du geste (le rognage change ce que voit le joueur)
    p.addEventListener('pointerup', fin); p.addEventListener('pointercancel', fin); // levé ou interrompu
  }

  // Carte lâchée depuis le menu : posée au point de dépôt.
  brancherDepot((c: Glissee, clientX: number, clientY: number) => {
    if ('fiche' in c || 'jeton' in c || 'voyage' in c || 'adversaire' in c || 'oracle' in c) return; // une fiche : c'est le module des fiches qui s'en occupe
    const r = table.getBoundingClientRect(); // la table
    const v = vue(); // vue
    const centre = versCanevas(v, clientX - r.left, clientY - r.top); // point du canevas sous le doigt
    const avant = etat.objets.length; // nombre avant
    etat.objets = poserCarte(etat.objets, crypto.randomUUID(), c, centre, r.width / v.zoom); // pose
    if (etat.objets.length === avant) { showToast('Trop de cartes sur la table.', 'error'); return; } // plafond
    choisi = etat.objets[etat.objets.length - 1].id; rognage = false; // la nouvelle carte est choisie
    modifie(); // dessine et sauve
  });
  // La grille d'une carte réglée dans la vue en grand suit sur la table ; une image effacée fait disparaître ses copies.
  ecouter(
    (carteId, g) => { etat.objets = majGrille(etat.objets, carteId, g); modifie(); },
    (ids) => { const n = retirerParImages(etat.objets, ids); if (n.length !== etat.objets.length) { etat.objets = n; modifie(); } },
  );

  // Clavier : Suppr retire la carte choisie, Échap quitte le rognage puis la sélection.
  document.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement | null; // où on tape
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return; // on écrit : ne pas toucher
    if (document.querySelector('dialog[open]')) return; // une boîte est ouverte
    if ((e.key === 'Delete' || e.key === 'Backspace') && choisi) { e.preventDefault(); retirer(); } // retire
    else if (e.key === 'Escape' && caviarId) finirCaviar(); // Échap quitte le pinceau
    else if (e.key === 'Escape' && mesureId) finirMesure(); // Échap quitte la mesure
    else if (e.key === 'Escape' && choisi) { if (rognage) rognage = false; else choisi = null; synchroniser(); } // quitte
  });

  synchroniser(); // premier dessin des cartes sauvegardées
  return { redessiner: placer, deselectionner: () => choisir(null), ecranJoueur: joueur }; // à la disposition de la table
}
