// Vue en grand d'une carte : titre modifiable, déplacement et zoom (souris, molette, pincement), grille d'hexagones réglable.
// La logique (réglage, tracé) est dans src/table/grilleCarte.ts ; ici, uniquement le DOM. Tout texte passe par textContent.
import { borner, deplacer, facteurMolette, pincer, vueDepart, zoomerAutour, type Pt, type Vue, ZOOM_MAX, ZOOM_MIN } from '../table/vue'; // géométrie de la vue
import {
  cheminHexagones, echelleTexte, glisserGrille, grilleDefaut, largeurCarte, modifierGrille, redimensionnerGrille, TAILLE_MAX, TAILLE_MIN, type GrilleCarte, type Orientation, type Unite,
} from '../table/grilleCarte'; // grille
import { NOM_MAX } from '../table/cartes'; // nom sûr
import { ajouterPoint, cumuls, echelleDefinie, longueurEnTexte, longueursSegments, retirerDernier, type PointMesure } from '../table/mesure'; // mesure de distances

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
    const svgMesure = document.createElementNS(NS, 'svg'); // calque de la mesure
    svgMesure.setAttribute('viewBox', `0 0 1 ${1 / ratio}`); // mêmes unités que la grille
    svgMesure.setAttribute('class', 'visionneuse-grille'); // même emprise, ne capte rien
    svgMesure.setAttribute('preserveAspectRatio', 'none'); // remplit la carte
    const ligneMesure = document.createElementNS(NS, 'polyline'); // la ligne brisée
    ligneMesure.setAttribute('fill', 'none'); // pas de remplissage
    ligneMesure.setAttribute('class', 'mesure-ligne'); // style
    ligneMesure.setAttribute('vector-effect', 'non-scaling-stroke'); // épaisseur fixe
    ligneMesure.setAttribute('stroke-linejoin', 'round'); // coins arrondis
    const pointsMesure = document.createElementNS(NS, 'path'); // un rond par point (segments nuls à bouts ronds)
    pointsMesure.setAttribute('fill', 'none'); // pas de remplissage
    pointsMesure.setAttribute('class', 'mesure-points'); // style
    pointsMesure.setAttribute('vector-effect', 'non-scaling-stroke'); // épaisseur fixe
    pointsMesure.setAttribute('stroke-linecap', 'round'); // bouts ronds = points
    svgMesure.append(ligneMesure, pointsMesure); // dans le calque
    scene.append(img, svg, svgMesure); // carte
    zone.append(scene); // dans la zone
    const indice = el('p', 'visionneuse-indice', 'Glisse pour déplacer · molette ou pincement pour zoomer'); // aide
    const echelleEtiquette = el('p', 'visionneuse-echelle'); // échelle affichée sur la carte
    zone.append(indice, echelleEtiquette); // aides
    // Mesure : barre d'outils en haut à gauche de la zone + étiquettes de distance posées sur la carte.
    let mesurer = false; // mode mesure actif ?
    let mesure: PointMesure[] = []; // points posés (largeurs de carte)
    const barreMesure = el('div', 'mesure-barre'); // boutons
    const btnMesurer = el('button', 'btn mesure-bouton', 'Mesurer'); // active / désactive
    btnMesurer.type = 'button'; // pas d'envoi
    const btnRetour = el('button', 'btn mesure-bouton', 'Annuler le dernier point'); // retire le dernier
    btnRetour.type = 'button'; // pas d'envoi
    const btnEffacer = el('button', 'btn mesure-bouton', 'Effacer la mesure'); // vide
    btnEffacer.type = 'button'; // pas d'envoi
    const totalMesure = el('span', 'mesure-total'); // « Total : 42 km »
    barreMesure.append(btnMesurer, btnRetour, btnEffacer, totalMesure); // assemble
    const etiquettes = el('div', 'mesure-etiquettes'); // étiquettes (HTML, taille fixe quel que soit le zoom)
    zone.append(barreMesure, etiquettes); // dans la zone

    // Panneau de réglages.
    const panneau = el('div', 'visionneuse-panneau'); // réglages de la grille
    panneau.append(el('h3', 'visionneuse-h', "Grille d'hexagones")); // titre
    const mettreAJour: Array<(g: GrilleCarte, sauf: HTMLElement | null) => void> = []; // mises à jour des contrôles
    // Un bloc « libellé au-dessus, contrôle en dessous ».
    const bloc = (libelle: string, ...contenu: HTMLElement[]): HTMLElement => { const b = el('div', 'reglage'); b.append(el('div', 'reglage-titre', libelle), ...contenu); return b; }; // bloc

    // Case « Afficher la grille » (libellé à côté de la case).
    const cocheActif = el('input', ''); // grille visible ?
    cocheActif.type = 'checkbox'; // case
    const ligneCoche = el('label', 'reglage-coche'); // case + libellé
    ligneCoche.append(cocheActif, el('span', '', 'Afficher la grille')); // assemble
    // Orientation.
    const orient = el('select', 'champ'); // orientation
    for (const [v, t] of [['ns', 'N / S : côtés plats au nord et au sud'], ['eo', "E / O : côtés plats à l'est et à l'ouest"]] as const) { const op = el('option', '', t); op.value = v; orient.append(op); } // choix
    // Échelle.
    const echelle = el('input', 'champ'); // valeur de l'échelle
    echelle.type = 'number'; // nombre
    echelle.min = '0.001'; // minimum
    echelle.step = 'any'; // décimales libres
    echelle.inputMode = 'decimal'; // clavier numérique
    const unite = el('select', 'champ'); // unité
    for (const [v, t] of [['m', 'mètres'], ['km', 'kilomètres'], ['mi', 'miles']] as const) { const op = el('option', '', t); op.value = v; unite.append(op); } // choix
    const ligneEchelle = el('div', 'reglage-ligne'); // [valeur] [unité]
    ligneEchelle.append(echelle, unite); // assemble

    // Réglage fin : −− − [nombre] + ++ puis un curseur. `pas` = petit pas ; les boutons doubles font 10 pas.
    interface CfgFin { libelle: string; min: number; max: number; pas: number; decimales: number; unite: string; log: boolean; lire: (g: GrilleCarte) => number; ecrire: (v: number) => Partial<GrilleCarte> }
    const fin = (c: CfgFin): HTMLElement => {
      const nb = el('input', 'champ reglage-nombre'); // valeur exacte
      nb.type = 'number'; // nombre
      nb.step = String(c.pas); // pas fin du clavier et des flèches
      nb.inputMode = 'decimal'; // clavier numérique
      const cur = el('input', 'reglage-curseur'); // curseur
      cur.type = 'range'; // curseur
      cur.min = '0'; // 0..1000 (position)
      cur.max = '1000'; // fin
      cur.step = '1'; // finesse du curseur
      const versPos = (v: number): number => Math.round(1000 * (c.log ? Math.log(v / c.min) / Math.log(c.max / c.min) : (v - c.min) / (c.max - c.min))); // valeur → position
      const depuisPos = (p: number): number => (c.log ? c.min * Math.pow(c.max / c.min, p / 1000) : c.min + ((c.max - c.min) * p) / 1000); // position → valeur
      const arrondi = (v: number): number => Number(v.toFixed(c.decimales)); // valeur propre
      const appliquer = (v: number, source: HTMLElement | null): void => {
        if (!Number.isFinite(v)) return; // saisie incomplète
        grille = modifierGrille(grille, c.ecrire(arrondi(v))); // enregistre (nettoyé)
        o.enregistrerGrille(grille); // sauvegarde
        for (const m of mettreAJour) m(grille, source); // met les autres contrôles d'accord
        rafraichir(); // redessine
      };
      const bouton = (t: string, delta: number, aide: string): HTMLButtonElement => { const b = el('button', 'btn reglage-bouton', t); b.type = 'button'; b.title = aide; b.setAttribute('aria-label', aide); b.addEventListener('click', () => appliquer(c.lire(grille) + delta, null)); return b; }; // bouton − ou +
      nb.addEventListener('input', () => appliquer(nb.valueAsNumber, nb)); // saisie
      cur.addEventListener('input', () => appliquer(depuisPos(Number(cur.value)), cur)); // curseur
      const ligne = el('div', 'reglage-fin'); // ligne de boutons
      ligne.append(bouton('−−', -10 * c.pas, 'Beaucoup moins'), bouton('−', -c.pas, 'Un peu moins'), nb, bouton('+', c.pas, 'Un peu plus'), bouton('++', 10 * c.pas, 'Beaucoup plus')); // assemble
      mettreAJour.push((g, sauf) => { const v = c.lire(g); if (sauf !== nb) nb.value = v.toFixed(c.decimales); if (sauf !== cur) cur.value = String(Math.min(1000, Math.max(0, versPos(Math.min(c.max, Math.max(c.min, v)))))); }); // suit le réglage
      return bloc(`${c.libelle}${c.unite !== '' ? ` (${c.unite})` : ''}`, ligne, cur); // bloc complet
    };
    const taille = fin({ libelle: 'Taille des hexagones', unite: '% de la largeur', min: TAILLE_MIN * 100, max: TAILLE_MAX * 100, pas: 0.01, decimales: 3, log: true, lire: (g) => g.taille * 100, ecrire: (v) => ({ taille: v / 100 }) }); // taille
    const dx = fin({ libelle: 'Décalage horizontal', unite: '% du motif', min: 0, max: 100, pas: 0.1, decimales: 2, log: false, lire: (g) => g.dx * 100, ecrire: (v) => ({ dx: v / 100 }) }); // décalage x
    const dy = fin({ libelle: 'Décalage vertical', unite: '% du motif', min: 0, max: 100, pas: 0.1, decimales: 2, log: false, lire: (g) => g.dy * 100, ecrire: (v) => ({ dy: v / 100 }) }); // décalage y
    const opacite = fin({ libelle: 'Opacité', unite: '%', min: 5, max: 100, pas: 5, decimales: 0, log: false, lire: (g) => g.opacite * 100, ecrire: (v) => ({ opacite: v / 100 }) }); // opacité
    const epaisseur = fin({ libelle: 'Épaisseur des traits', unite: 'px', min: 0.5, max: 6, pas: 0.5, decimales: 1, log: false, lire: (g) => g.epaisseur, ecrire: (v) => ({ epaisseur: v }) }); // épaisseur
    // Couleur.
    const couleur = el('input', 'reglage-couleur'); // couleur du trait
    couleur.type = 'color'; // sélecteur
    // Mode « caler à la main ».
    let calage = false; // un doigt glisse la grille, deux doigts la redimensionnent
    const btnCalage = el('button', 'btn reglage-calage', 'Caler à la main : désactivé'); // bascule
    btnCalage.type = 'button'; // pas d'envoi
    btnCalage.addEventListener('click', () => { calage = !calage; if (calage && mesurer) btnMesurer.click(); btnCalage.textContent = calage ? 'Caler à la main : activé' : 'Caler à la main : désactivé'; btnCalage.classList.toggle('actif', calage); zone.classList.toggle('calage', calage); indice.textContent = calage ? 'Calage : glisse pour déplacer la grille · pince pour la redimensionner' : 'Glisse pour déplacer · molette ou pincement pour zoomer'; }); // bascule
    const aideCalage = el('p', 'visionneuse-resume', 'Quand c\'est activé, un doigt déplace la grille et deux doigts changent sa taille (molette sur PC). Désactive pour redéplacer la carte.'); // aide
    const resume = el('p', 'visionneuse-resume'); // « Carte ≈ 100 km de large »
    const raz = el('button', 'btn', 'Remettre les réglages de départ'); // remise à zéro
    raz.type = 'button'; // pas d'envoi
    raz.addEventListener('click', () => { grille = { ...grilleDefaut(), actif: true }; o.enregistrerGrille(grille); refleter(); }); // départ, grille visible
    panneau.append(
      ligneCoche, bloc('Orientation', orient), btnCalage, aideCalage, taille, bloc('Échelle : 1 hexagone =', ligneEchelle), dx, dy,
      bloc('Couleur des traits', couleur), opacite, epaisseur, resume, raz,
    ); // le panneau

    const corps = el('div', 'visionneuse-corps'); // zone + panneau
    corps.append(zone, panneau); // assemble
    d.append(tete, corps); // la boîte
    document.body.append(d); // dans la page

    // Applique la vue à la carte.
    const poserVue = (): void => { scene.style.transform = `translate(${vue.tx}px, ${vue.ty}px) scale(${vue.zoom})`; placerEtiquettes(); }; // transformation + étiquettes de mesure
    // Redessine la mesure (ligne, points, étiquettes, boutons) d'après les points posés.
    function dessinerMesure(): void {
      const ok = echelleDefinie(grille); // échelle définie ?
      if (!ok && mesurer) { mesurer = false; zone.classList.remove('mesure'); } // plus d'échelle : on sort du mode
      btnMesurer.disabled = !ok; // inutilisable sans échelle
      btnMesurer.title = ok ? 'Pose des points sur la carte pour mesurer (ligne droite ou brisée)' : "Affiche d'abord la grille et règle l'échelle de la carte"; // aide
      btnMesurer.textContent = mesurer ? 'Mesurer : activé' : 'Mesurer'; // état
      btnMesurer.classList.toggle('actif', mesurer); // surbrillance
      btnRetour.hidden = mesure.length === 0; // rien à annuler
      btnEffacer.hidden = mesure.length === 0; // rien à effacer
      const visible = ok && mesure.length > 0; // on montre la mesure ?
      svgMesure.style.display = visible ? 'block' : 'none'; // calque
      ligneMesure.setAttribute('points', mesure.map((p) => `${p.x},${p.y}`).join(' ')); // ligne brisée
      pointsMesure.setAttribute('d', mesure.map((p) => `M${p.x} ${p.y}L${p.x} ${p.y}`).join('')); // un point = segment nul
      etiquettes.replaceChildren(); // vide
      totalMesure.textContent = ''; // total effacé
      if (!visible || !ok) { return; } // rien d'autre à montrer
      const seg = longueursSegments(mesure); // longueurs
      const cum = cumuls(mesure); // cumuls
      seg.forEach((l, i) => { // une étiquette par segment (si plusieurs) au milieu
        if (mesure.length > 2) { const e = el('span', 'mesure-etiquette', longueurEnTexte(l, grille)); e.dataset.x = String((mesure[i].x + mesure[i + 1].x) / 2); e.dataset.y = String((mesure[i].y + mesure[i + 1].y) / 2); etiquettes.append(e); } // étiquette du segment
      });
      if (mesure.length > 1) totalMesure.textContent = mesure.length > 2 ? `Total : ${longueurEnTexte(cum[cum.length - 1], grille)}` : `Distance : ${longueurEnTexte(cum[1], grille)}`; // total cumulé
      if (mesure.length > 1) { const f = mesure[mesure.length - 1]; const e = el('span', 'mesure-etiquette mesure-etiquette-total', longueurEnTexte(cum[cum.length - 1], grille)); e.dataset.x = String(f.x); e.dataset.y = String(f.y); etiquettes.append(e); } // total au dernier point
      placerEtiquettes(); // positions
    }
    // Place les étiquettes (coordonnées carte → zone) selon la vue.
    function placerEtiquettes(): void {
      for (const e of Array.from(etiquettes.children) as HTMLElement[]) { // chaque étiquette
        e.style.left = `${vue.tx + Number(e.dataset.x) * LARGEUR_SCENE * vue.zoom}px`; // x dans la zone
        e.style.top = `${vue.ty + Number(e.dataset.y) * LARGEUR_SCENE * vue.zoom}px`; // y dans la zone
      }
    }
    btnMesurer.addEventListener('click', () => { if (!echelleDefinie(grille)) return; mesurer = !mesurer; if (mesurer && calage) btnCalage.click(); zone.classList.toggle('mesure', mesurer); indice.textContent = mesurer ? 'Mesure : touche la carte pour poser des points (ligne brisée) · glisse pour déplacer' : 'Glisse pour déplacer · molette ou pincement pour zoomer'; dessinerMesure(); }); // bascule
    btnRetour.addEventListener('click', () => { mesure = retirerDernier(mesure); dessinerMesure(); }); // annule le dernier
    btnEffacer.addEventListener('click', () => { mesure = []; dessinerMesure(); }); // efface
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
    // Résumé + dessin.
    function rafraichir(): void {
      resume.textContent = grille.actif ? `La carte fait environ ${largeurCarte(grille)} de large.` : 'La grille est cachée.'; // résumé
      dessinerGrille(); // redessine
      dessinerMesure(); // la mesure suit l'échelle
    }
    // Met tous les contrôles d'accord avec le réglage.
    function refleter(): void {
      cocheActif.checked = grille.actif; // case
      orient.value = grille.orientation; // orientation
      echelle.value = String(Number(grille.echelle.toPrecision(6))); // échelle
      unite.value = grille.unite; // unité
      couleur.value = grille.couleur; // couleur
      for (const m of mettreAJour) m(grille, null); // curseurs et nombres
      rafraichir(); // redessine
    }
    // Branche un contrôle simple : à chaque changement on lit la valeur, on enregistre et on redessine.
    const brancher = (c: HTMLElement, lire: () => Partial<GrilleCarte>, evt: string): void => {
      c.addEventListener(evt, () => { grille = modifierGrille(grille, lire()); o.enregistrerGrille(grille); for (const m of mettreAJour) m(grille, null); rafraichir(); }); // met à jour
    };
    brancher(cocheActif, () => ({ actif: cocheActif.checked }), 'change'); // visible
    brancher(orient, () => ({ orientation: orient.value as Orientation }), 'change'); // orientation
    brancher(echelle, () => ({ echelle: Number(echelle.value) }), 'input'); // échelle
    brancher(unite, () => ({ unite: unite.value as Unite }), 'change'); // unité
    brancher(couleur, () => ({ couleur: couleur.value }), 'input'); // couleur
    // Quand le calage à la main change la grille, on remet les contrôles d'accord.
    const apresCalage = (): void => { o.enregistrerGrille(grille); echelle.value = String(Number(grille.echelle.toPrecision(6))); for (const m of mettreAJour) m(grille, null); rafraichir(); }; // synchronise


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


    // Gestes : un pointeur déplace (ou, en mode calage, déplace la grille), deux pointeurs pincent, la molette zoome.
    const pointeurs = new Map<number, Pt>(); // pointeurs actifs (position dans la zone)
    let debutPince: { a: Pt; b: Pt; v: Vue } | null = null; // départ d'un pincement
    let distPrec = 0; // écartement précédent (calage)
    let toucher: { id: number; x: number; y: number; bouge: boolean } | null = null; // un toucher simple en cours (pour poser un point)
    const pos = (e: PointerEvent): Pt => { const r = zone.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }; // position dans la zone
    const deux = (): [Pt, Pt] | null => { const p = [...pointeurs.values()]; return p.length >= 2 ? [p[0], p[1]] : null; }; // les deux premiers
    const enLargeurs = (p: Pt): Pt => ({ x: (p.x - vue.tx) / vue.zoom / LARGEUR_SCENE, y: (p.y - vue.ty) / vue.zoom / LARGEUR_SCENE }); // point d'écran → largeurs de carte
    zone.addEventListener('pointerdown', (e) => {
      if (e.target instanceof Element && e.target.closest('button')) return; // un bouton garde son clic
      zone.setPointerCapture(e.pointerId); // suit le pointeur hors de la zone
      pointeurs.set(e.pointerId, pos(e)); // mémorise
      toucher = pointeurs.size === 1 ? { id: e.pointerId, x: e.clientX, y: e.clientY, bouge: false } : null; // un seul doigt : peut devenir un point
      const p = deux(); // deux doigts ?
      debutPince = p ? { a: p[0], b: p[1], v: vue } : null; // départ du pincement
      distPrec = p ? Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y) : 0; // écartement
    });
    zone.addEventListener('pointermove', (e) => {
      const avant = pointeurs.get(e.pointerId); // ancienne position
      if (!avant) return; // pointeur inconnu
      const maintenant = pos(e); // nouvelle position
      if (toucher && Math.hypot(e.clientX - toucher.x, e.clientY - toucher.y) > 6) toucher.bouge = true; // ce n'est plus un simple toucher
      pointeurs.set(e.pointerId, maintenant); // mémorise
      const p = deux(); // deux doigts ?
      if (calage && grille.actif) { // calage : la grille bouge, la carte reste
        if (p) { // pincement : taille autour du milieu des doigts
          const dist = Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y); // écartement actuel
          if (distPrec > 1 && dist > 1) { const m = enLargeurs({ x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 }); grille = redimensionnerGrille(grille, dist / distPrec, m.x, m.y); apresCalage(); } // redimensionne
          distPrec = dist; // mémorise
        } else if (pointeurs.size === 1) { grille = glisserGrille(grille, (maintenant.x - avant.x) / vue.zoom / LARGEUR_SCENE, (maintenant.y - avant.y) / vue.zoom / LARGEUR_SCENE); apresCalage(); } // glisse
        return; // la vue ne bouge pas
      }
      if (p && debutPince) vue = pincer(debutPince.v, debutPince.a, debutPince.b, p[0], p[1]); // pincement
      else if (pointeurs.size === 1) vue = deplacer(vue, maintenant.x - avant.x, maintenant.y - avant.y); // déplacement
      poserVue(); // applique
    });
    const lacher = (e: PointerEvent): void => {
      if (e.type === 'pointerup' && toucher && toucher.id === e.pointerId && !toucher.bouge && mesurer && !calage && echelleDefinie(grille) && pointeurs.size === 1) { // toucher simple en mode mesure
        const q = enLargeurs(pos(e)); // point en largeurs de carte
        if (q.x >= 0 && q.x <= 1 && q.y >= 0 && q.y <= 1 / ratio) { mesure = ajouterPoint(mesure, q); dessinerMesure(); } // seulement sur la carte
      }
      toucher = null; // terminé
      pointeurs.delete(e.pointerId); debutPince = null; const p = deux(); if (p) { debutPince = { a: p[0], b: p[1], v: vue }; distPrec = Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y); } }; // fin d'un pointeur
    zone.addEventListener('pointerup', lacher); // relâché
    zone.addEventListener('pointercancel', lacher); // interrompu
    zone.addEventListener('wheel', (e) => {
      e.preventDefault(); // pas de défilement de la page
      const r = zone.getBoundingClientRect(); // zone
      const f = facteurMolette(e.deltaY, e.deltaMode, e.ctrlKey); // facteur
      if (calage && grille.actif) { const m = enLargeurs({ x: e.clientX - r.left, y: e.clientY - r.top }); grille = redimensionnerGrille(grille, f, m.x, m.y); apresCalage(); return; } // calage : taille de la grille
      vue = zoomerAutour(vue, f, e.clientX - r.left, e.clientY - r.top); // zoom autour du curseur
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
