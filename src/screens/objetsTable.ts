// Les cartes posées sur la table : dessin, sélection, déplacement, redimensionnement (poignées, pincement), rognage.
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
import { brancherDepot, ecouter, type CarteGlissee } from '../ui/pontCartes'; // glisser depuis le volet
import { showToast } from '../ui/toast'; // messages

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
}

// Ce que rend le module.
export interface ObjetsTable {
  redessiner: () => void; // la vue a changé : replace les poignées
  deselectionner: () => void; // clic dans le vide
}

// Branche les cartes posées.
export function initObjets(f: Fournitures): ObjetsTable {
  const { table, monde, etat } = f; // raccourcis
  const dessins = new Map<string, Dessin>(); // id → dessin
  const images = new Map<string, Promise<string | undefined>>(); // images lues (cache)
  let banque: Promise<BanqueImages> | undefined; // banque ouverte une fois
  let choisi: string | null = null; // objet sélectionné
  let rognage = false; // mode rognage ?

  // Calque des poignées et de la barre d'actions, en pixels d'écran (il ne grossit pas avec le zoom).
  const calque = document.createElement('div'); // calque
  calque.className = 'objet-calque'; // style
  table.append(calque); // dans la table
  const cadre = document.createElement('div'); // cadre de sélection
  cadre.className = 'objet-cadre'; // style
  const barre = document.createElement('div'); // barre d'actions
  barre.className = 'objet-barre'; // style
  barre.setAttribute('role', 'toolbar'); // pour les lecteurs d'écran
  barre.setAttribute('aria-label', 'Actions sur la carte'); // nom
  calque.append(cadre, barre); // ajoute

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
    clip.append(img, svg); // image + grille
    el.append(ombre, clip); // assemble
    monde.append(el); // sur la table
    const d: Dessin = { el, clip, img, ombre, svg, chemin, imageId: '', cleGrille: '' }; // dessin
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
    placer(); // poignées
  };

  // Un bouton de la barre.
  const bouton = (texte: string, titre: string, clic: () => void): HTMLButtonElement => {
    const b = document.createElement('button'); // bouton
    b.type = 'button'; // pas d'envoi
    b.className = 'objet-bouton'; // style
    b.textContent = texte; // texte (jamais de HTML)
    b.title = titre; // aide
    b.setAttribute('aria-label', titre); // nom accessible
    b.addEventListener('pointerdown', (e) => e.stopPropagation()); // la table ne déplace pas
    b.addEventListener('click', clic); // action
    return b; // bouton
  };
  const bRogner = bouton('✂ Rogner', 'Rogner la carte (cadre ajustable)', () => { rognage = !rognage; synchroniser(); }); // entre et sort du rognage
  const bSans = bouton('Tout l’image', 'Enlever le rognage', () => { const o = trouver(choisi); if (o) { remplacer(sansRogne(o)); modifie(); } }); // ré-affiche toute l'image
  const bOrigine = bouton('1:1', "Remettre à la taille d'origine", () => { const o = trouver(choisi); if (o) { remplacer(tailleOrigine(o)); modifie(); } }); // taille d'origine
  const bDevant = bouton('▲ Devant', 'Mettre devant les autres', () => { if (choisi) { etat.objets = changerOrdre(etat.objets, choisi, 'devant'); modifie(); } }); // devant
  const bDerriere = bouton('▼ Derrière', 'Mettre derrière les autres', () => { if (choisi) { etat.objets = changerOrdre(etat.objets, choisi, 'derriere'); modifie(); } }); // derrière
  const bRetirer = bouton('🗑 Retirer', 'Retirer de la table (la carte reste dans le menu)', () => retirer()); // retire
  barre.append(bRogner, bSans, bOrigine, bDevant, bDerriere, bRetirer); // dans la barre

  // Retire l'objet choisi de la table.
  const retirer = (): void => {
    if (!choisi) return; // rien de choisi
    etat.objets = retirerObjet(etat.objets, choisi); // sans lui
    choisi = null; rognage = false; // plus de sélection
    modifie(); // dessine et sauve
  };
  // Après un changement des données : redessine et sauvegarde.
  const modifie = (): void => { synchroniser(); f.sauver(); };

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

  // Place le cadre, les poignées et la barre selon l'objet choisi et la vue.
  function placer(): void {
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
    bRogner.textContent = rognage ? '✓ Fini' : '✂ Rogner'; // libellé selon le mode
    bSans.hidden = !(rognage && (o.rogne.w < 1 || o.rogne.h < 1)); // « tout l'image » seulement s'il y a un rognage
    const largeurBarre = barre.offsetWidth; // largeur de la barre
    const zone = table.getBoundingClientRect(); // taille de la table
    const bas = y + h + 8; // sous la carte
    const top = y - 56 >= 8 ? y - 56 : bas + 56 <= zone.height ? bas : 8; // au-dessus si possible, sinon dessous, sinon en haut
    barre.style.left = `${Math.max(8, Math.min(zone.width - largeurBarre - 8, x + w / 2 - largeurBarre / 2))}px`; // centrée, dans la table
    barre.style.top = `${top}px`; // hauteur
  }

  // Sélectionne un objet (met-le en évidence).
  const choisir = (id: string | null): void => {
    if (choisi === id) return; // rien ne change
    choisi = id; rognage = false; // sortie du rognage
    synchroniser(); // redessine
  };

  // Gestes sur une carte : un doigt déplace, deux doigts redimensionnent (pincement).
  function brancherGestes(id: string, el: HTMLElement): void {
    const doigts = new Map<number, { x: number; y: number }>(); // doigts posés sur cette carte (écran)
    let depart: { o: ObjetCarte; p: { x: number; y: number }; d: number } | null = null; // état au début du geste
    const pos = (e: PointerEvent): { x: number; y: number } => { const r = table.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }; // position dans la table
    const commencer = (): void => {
      const o = trouver(id); // l'objet
      if (!o) { depart = null; return; } // disparu
      const [a, b] = [...doigts.values()]; // doigts
      depart = { o, p: a, d: b ? Math.hypot(b.x - a.x, b.y - a.y) : 0 }; // point de départ
    };
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return; // clic principal seulement (le clic droit reste libre)
      e.stopPropagation(); // la table ne déplace pas sa vue
      el.setPointerCapture(e.pointerId); // on suit le doigt partout
      doigts.set(e.pointerId, pos(e)); // retient
      choisir(id); // sélectionne
      commencer(); // nouveau départ (un ou deux doigts)
    });
    el.addEventListener('pointermove', (e) => {
      if (!doigts.has(e.pointerId) || !depart) return; // pas enfoncé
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
    const fin = (): void => { depart = null; }; // fin du geste
    p.addEventListener('pointerup', fin); p.addEventListener('pointercancel', fin); // levé ou interrompu
  }

  // Carte lâchée depuis le menu : posée au point de dépôt.
  brancherDepot((c: CarteGlissee, clientX: number, clientY: number) => {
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
    else if (e.key === 'Escape' && choisi) { if (rognage) rognage = false; else choisi = null; synchroniser(); } // quitte
  });

  synchroniser(); // premier dessin des cartes sauvegardées
  return { redessiner: placer, deselectionner: () => choisir(null) }; // à la disposition de la table
}
