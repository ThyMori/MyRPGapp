// Vue en grand d'une carte : titre modifiable, déplacement et zoom (souris, molette, pincement), grille d'hexagones réglable.
// La logique (réglage, tracé) est dans src/table/grilleCarte.ts ; ici, uniquement le DOM. Tout texte passe par textContent.
import { borner, deplacer, facteurMolette, pincer, vueDepart, zoomerAutour, type Pt, type Vue, ZOOM_MAX, ZOOM_MIN } from '../table/vue'; // géométrie de la vue
import {
  cheminHexagones, echelleTexte, grilleDefaut, largeurCarte, modifierGrille, TAILLE_MAX, TAILLE_MIN, type GrilleCarte, type Orientation, type Unite,
} from '../table/grilleCarte'; // grille
import { NOM_MAX } from '../table/cartes'; // nom sûr

const LARGEUR_SCENE = 1000; // largeur de la carte à zoom 1, en pixels d'écran

// Ce que la visionneuse a besoin de savoir de la carte et de l'application.
export interface OptionsVisionneuse {
  nom: string; // nom actuel
  image: string; // data URL sûre (contrôlée par l'appelant)
  w: number; // largeur de l'image
  h: number; // hauteur de l'image
  grille: GrilleCarte | undefined; // grille enregistrée
  renommer: (nom: string) => string; // enregistre le nouveau nom, rend le nom retenu
  enregistrerGrille: (g: GrilleCarte) => void; // enregistre la grille
}

// Crée un élément avec une classe et un texte.
function el<K extends keyof HTMLElementTagNameMap>(balise: K, classe: string, texte?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(balise); // élément
  e.className = classe; // style
  if (texte !== undefined) e.textContent = texte; // texte (jamais de HTML)
  return e; // élément
}

// Ouvre la visionneuse. Rend une promesse résolue à la fermeture.
export function ouvrirVisionneuse(o: OptionsVisionneuse): Promise<void> {
  return new Promise((fini) => {
    let grille = o.grille ?? grilleDefaut(); // réglage courant
    let vue: Vue = vueDepart(); // vue courante
    const ratio = Math.max(1, o.w) / Math.max(1, o.h); // largeur / hauteur
    const hauteurScene = LARGEUR_SCENE / ratio; // hauteur de la carte à zoom 1

    const d = el('dialog', 'visionneuse'); // boîte plein écran
    // En-tête : titre modifiable (bien visible) + fermer.
    const tete = el('div', 'visionneuse-tete'); // ligne du haut
    const crayon = el('span', 'visionneuse-crayon', '✎'); // rappel visuel : le nom se modifie
    crayon.setAttribute('aria-hidden', 'true'); // décoratif
    const titre = el('input', 'visionneuse-titre'); // nom modifiable
    titre.type = 'text'; // texte
    titre.maxLength = NOM_MAX; // longueur max
    titre.value = o.nom; // valeur de départ
    titre.setAttribute('aria-label', 'Nom de la carte'); // nom pour les lecteurs d'écran
    titre.title = 'Touche ici pour renommer la carte'; // aide
    const valider = (): void => { titre.value = o.renommer(titre.value); }; // enregistre le nom
    titre.addEventListener('change', valider); // à la fin de la saisie
    titre.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); titre.blur(); } }); // Entrée valide
    const btnReglages = el('button', 'btn visionneuse-reglages', 'Grille'); // ouvre/ferme le panneau (téléphone)
    btnReglages.type = 'button'; // pas d'envoi
    const btnFermer = el('button', 'btn btn-primary', 'Fermer'); // fermer
    btnFermer.type = 'button'; // pas d'envoi
    btnFermer.addEventListener('click', () => d.close()); // ferme
    tete.append(crayon, titre, btnReglages, btnFermer); // assemble

    // Zone de la carte.
    const zone = el('div', 'visionneuse-zone'); // fenêtre sur la carte
    const scene = el('div', 'visionneuse-scene'); // la carte : déplacée et zoomée par la vue
    scene.style.width = `${LARGEUR_SCENE}px`; // largeur
    scene.style.height = `${hauteurScene}px`; // hauteur
    const img = el('img', 'visionneuse-fond'); // image de la carte
    img.src = o.image; // data URL sûre
    img.alt = o.nom; // texte alternatif
    img.draggable = false; // pas de glisser natif
    const NS = 'http://www.w3.org/2000/svg'; // espace de noms SVG
    const svg = document.createElementNS(NS, 'svg'); // calque de la grille
    svg.setAttribute('viewBox', `0 0 1 ${1 / ratio}`); // unités : largeur de la carte = 1
    svg.setAttribute('class', 'visionneuse-grille'); // style
    svg.setAttribute('preserveAspectRatio', 'none'); // remplit la carte
    const chemin = document.createElementNS(NS, 'path'); // tous les hexagones
    chemin.setAttribute('fill', 'none'); // pas de remplissage
    chemin.setAttribute('vector-effect', 'non-scaling-stroke'); // trait de même épaisseur quel que soit le zoom
    chemin.setAttribute('stroke-linejoin', 'round'); // coins arrondis
    svg.append(chemin); // dans le calque
    scene.append(img, svg); // carte
    zone.append(scene); // dans la zone
    const indice = el('p', 'visionneuse-indice', 'Glisse pour déplacer · molette ou pincement pour zoomer'); // aide
    const echelleEtiquette = el('p', 'visionneuse-echelle'); // échelle affichée sur la carte
    zone.append(indice, echelleEtiquette); // aides

    // Panneau de réglages.
    const panneau = el('div', 'visionneuse-panneau'); // réglages de la grille
    panneau.append(el('h3', 'visionneuse-h', 'Grille d\'hexagones')); // titre
    const champ = (libelle: string, controle: HTMLElement): HTMLLabelElement => { const l = el('label', 'visionneuse-champ'); l.append(el('span', '', libelle), controle); return l; }; // ligne étiquette + contrôle
    const curseur = (min: number, max: number, pas: number): HTMLInputElement => { const i = el('input', ''); i.type = 'range'; i.min = String(min); i.max = String(max); i.step = String(pas); return i; }; // curseur

    const cocheActif = el('input', ''); // grille visible ?
    cocheActif.type = 'checkbox'; // case
    const orient = el('select', 'champ'); // orientation
    for (const [v, t] of [['ns', 'N / S : côtés plats au nord et au sud'], ['eo', 'E / O : côtés plats à l\'est et à l\'ouest']] as const) { const op = el('option', '', t); op.value = v; orient.append(op); } // choix
    const taille = curseur(TAILLE_MIN, TAILLE_MAX, 0.001); // taille des hexagones
    const echelle = el('input', 'champ'); // valeur de l'échelle
    echelle.type = 'number'; // nombre
    echelle.min = '0.001'; // minimum
    echelle.step = 'any'; // décimales libres
    const unite = el('select', 'champ'); // unité
    for (const [v, t] of [['m', 'mètres'], ['km', 'kilomètres'], ['mi', 'miles']] as const) { const op = el('option', '', t); op.value = v; unite.append(op); } // choix
    const ligneEchelle = el('div', 'visionneuse-ligne'); // « 1 hexagone = [valeur] [unité] »
    ligneEchelle.append(echelle, unite); // assemble
    const dx = curseur(0, 1, 0.005); // décalage horizontal
    const dy = curseur(0, 1, 0.005); // décalage vertical
    const couleur = el('input', ''); // couleur du trait
    couleur.type = 'color'; // sélecteur
    const opacite = curseur(0.05, 1, 0.05); // opacité
    const epaisseur = curseur(0.5, 6, 0.5); // épaisseur
    const resume = el('p', 'visionneuse-resume'); // « Carte ≈ 100 km de large »
    const raz = el('button', 'btn', 'Remettre les réglages de départ'); // remise à zéro
    raz.type = 'button'; // pas d'envoi
    raz.addEventListener('click', () => { grille = { ...grilleDefaut(), actif: true }; enregistrer(); refleter(); }); // départ, grille visible
    panneau.append(
      champ('Afficher la grille', cocheActif), champ('Orientation', orient), champ('Taille des hexagones', taille),
      champ('Échelle : 1 hexagone =', ligneEchelle), champ('Décalage horizontal', dx), champ('Décalage vertical', dy),
      champ('Couleur des traits', couleur), champ('Opacité', opacite), champ('Épaisseur', epaisseur), resume, raz,
    ); // le panneau

    const corps = el('div', 'visionneuse-corps'); // zone + panneau
    corps.append(zone, panneau); // assemble
    d.append(tete, corps); // la boîte
    document.body.append(d); // dans la page

    // Applique la vue à la carte.
    const poserVue = (): void => { scene.style.transform = `translate(${vue.tx}px, ${vue.ty}px) scale(${vue.zoom})`; }; // transformation
    // Redessine la grille d'après le réglage.
    const dessinerGrille = (): void => {
      svg.style.display = grille.actif ? 'block' : 'none'; // visible ou non
      if (!grille.actif) { echelleEtiquette.textContent = ''; return; } // éteinte
      chemin.setAttribute('d', cheminHexagones(ratio, grille)); // tracé
      chemin.setAttribute('stroke', grille.couleur); // couleur
      chemin.setAttribute('stroke-opacity', String(grille.opacite)); // opacité
      chemin.setAttribute('stroke-width', String(grille.epaisseur)); // épaisseur
      echelleEtiquette.textContent = echelleTexte(grille); // échelle
    };
    // Met les contrôles d'accord avec le réglage.
    const refleter = (): void => {
      cocheActif.checked = grille.actif; // case
      orient.value = grille.orientation; // orientation
      taille.value = String(grille.taille); // taille
      echelle.value = String(Number(grille.echelle.toPrecision(6))); // échelle
      unite.value = grille.unite; // unité
      dx.value = String(grille.dx); // décalage
      dy.value = String(grille.dy); // décalage
      couleur.value = grille.couleur; // couleur
      opacite.value = String(grille.opacite); // opacité
      epaisseur.value = String(grille.epaisseur); // épaisseur
      resume.textContent = grille.actif ? `La carte fait environ ${largeurCarte(grille)} de large.` : 'La grille est cachée.'; // résumé
      dessinerGrille(); // redessine
    };
    // Enregistre le réglage (nettoyé) dans la carte.
    const enregistrer = (): void => { grille = modifierGrille(grille, {}); o.enregistrerGrille(grille); }; // sauvegarde
    // Branche un contrôle : à chaque changement on lit la valeur, on enregistre et on redessine (sans toucher au contrôle en cours de saisie).
    const brancher = (c: HTMLElement, lire: () => Partial<GrilleCarte>, evt: string): void => {
      c.addEventListener(evt, () => { grille = modifierGrille(grille, lire()); o.enregistrerGrille(grille); resume.textContent = grille.actif ? `La carte fait environ ${largeurCarte(grille)} de large.` : 'La grille est cachée.'; dessinerGrille(); }); // met à jour
    };
    brancher(cocheActif, () => ({ actif: cocheActif.checked }), 'change'); // visible
    brancher(orient, () => ({ orientation: orient.value as Orientation }), 'change'); // orientation
    brancher(taille, () => ({ taille: Number(taille.value) }), 'input'); // taille
    brancher(echelle, () => ({ echelle: Number(echelle.value) }), 'input'); // échelle
    brancher(unite, () => ({ unite: unite.value as Unite }), 'change'); // unité
    brancher(dx, () => ({ dx: Number(dx.value) }), 'input'); // décalage
    brancher(dy, () => ({ dy: Number(dy.value) }), 'input'); // décalage
    brancher(couleur, () => ({ couleur: couleur.value }), 'input'); // couleur
    brancher(opacite, () => ({ opacite: Number(opacite.value) }), 'input'); // opacité
    brancher(epaisseur, () => ({ epaisseur: Number(epaisseur.value) }), 'input'); // épaisseur

    // Ajuste la vue pour voir toute la carte, centrée.
    const ajuster = (): void => {
      const r = zone.getBoundingClientRect(); // taille de la zone
      const z = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.min(r.width / LARGEUR_SCENE, r.height / hauteurScene) * 0.96)); // zoom qui rentre
      vue = borner({ zoom: z, tx: (r.width - LARGEUR_SCENE * z) / 2, ty: (r.height - hauteurScene * z) / 2 }); // centrée
      poserVue(); // applique
    };
    const btnAjuster = el('button', 'btn visionneuse-ajuster', 'Tout voir'); // recentrer
    btnAjuster.type = 'button'; // pas d'envoi
    btnAjuster.addEventListener('click', ajuster); // recentre
    zone.append(btnAjuster); // dans la zone

    // Gestes : un pointeur déplace, deux pointeurs pincent, la molette zoome.
    const pointeurs = new Map<number, Pt>(); // pointeurs actifs (position dans la zone)
    let debutPince: { a: Pt; b: Pt; v: Vue } | null = null; // départ d'un pincement
    const pos = (e: PointerEvent): Pt => { const r = zone.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }; // position dans la zone
    const deux = (): [Pt, Pt] | null => { const p = [...pointeurs.values()]; return p.length >= 2 ? [p[0], p[1]] : null; }; // les deux premiers
    zone.addEventListener('pointerdown', (e) => {
      if (e.target instanceof Element && e.target.closest('button')) return; // un bouton garde son clic
      zone.setPointerCapture(e.pointerId); // suit le pointeur hors de la zone
      pointeurs.set(e.pointerId, pos(e)); // mémorise
      const p = deux(); // deux doigts ?
      debutPince = p ? { a: p[0], b: p[1], v: vue } : null; // départ du pincement
    });
    zone.addEventListener('pointermove', (e) => {
      const avant = pointeurs.get(e.pointerId); // ancienne position
      if (!avant) return; // pointeur inconnu
      const maintenant = pos(e); // nouvelle position
      pointeurs.set(e.pointerId, maintenant); // mémorise
      const p = deux(); // deux doigts ?
      if (p && debutPince) vue = pincer(debutPince.v, debutPince.a, debutPince.b, p[0], p[1]); // pincement
      else if (pointeurs.size === 1) vue = deplacer(vue, maintenant.x - avant.x, maintenant.y - avant.y); // déplacement
      poserVue(); // applique
    });
    const lacher = (e: PointerEvent): void => { pointeurs.delete(e.pointerId); debutPince = null; const p = deux(); if (p) debutPince = { a: p[0], b: p[1], v: vue }; }; // fin d'un pointeur
    zone.addEventListener('pointerup', lacher); // relâché
    zone.addEventListener('pointercancel', lacher); // interrompu
    zone.addEventListener('wheel', (e) => {
      e.preventDefault(); // pas de défilement de la page
      const r = zone.getBoundingClientRect(); // zone
      vue = zoomerAutour(vue, facteurMolette(e.deltaY, e.deltaMode, e.ctrlKey), e.clientX - r.left, e.clientY - r.top); // zoom autour du curseur
      poserVue(); // applique
    }, { passive: false });

    // Panneau des réglages : sur téléphone, il s'ouvre et se ferme.
    btnReglages.addEventListener('click', () => { d.classList.toggle('reglages-ouverts'); }); // bascule

    d.addEventListener('close', () => { valider(); d.remove(); fini(); }); // nom enregistré, boîte retirée
    refleter(); // contrôles d'accord
    d.showModal(); // ouvre (Échap ferme)
    ajuster(); // vue d'ensemble (la taille de la zone est connue une fois la boîte ouverte)
  });
}
