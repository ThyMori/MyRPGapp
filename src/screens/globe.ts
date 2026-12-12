// Écran « Carte » de GodHorizon : un globe terrestre qu'on tourne au doigt ou à la souris.
// Fond : Natural Earth via world-atlas (domaine public). Zoom maximal : un pays, avec son nom et sa frontière.
import { geoContains, geoGraticule10, geoOrthographic, geoPath } from 'd3-geo'; // projection et tracé
import type { GeoPermissibleObjects } from 'd3-geo'; // type des objets à tracer
import type { Feature, FeatureCollection, MultiLineString } from 'geojson'; // formes géographiques
import * as THREE from 'three'; // 3D (rotation fluide sur la carte graphique)
import { feature, mesh } from 'topojson-client'; // conversion du fichier de pays
import type { Topology } from 'topojson-specification'; // type du fichier
import { numericToAlpha2 } from 'i18n-iso-countries'; // code ONU → code à 2 lettres
import { byId } from '../ui/dom'; // éléments
import { onScreenShown } from '../ui/nav'; // navigation
import { centrerSur, lireVue, montrerRegions, nommerPays, tourner, zoomer, zoomMaxPour, type VueGlobe } from '../globe/vue'; // logique pure
import { carresVisibles, echelle, placerEtiquettes, seuilLocalites, seuilPopulation, type Ville } from '../globe/villes'; // villes du globe
import { LARGEUR_HEXAS_KM, centreHexa, hexasVisibles, sommetsHexa } from '../globe/hexa'; // cases à 1 km de centre à centre
import { OBJETS, genererProps, type Prop } from '../globe/props'; // objets posés sur le sol
import { creerObjets } from '../globe/propsMesh'; // modèles 3D des objets
import { VueInclinee } from '../globe/inclinee'; // vue inclinée en perspective
import { EPOQUE_ACTUELLE, epoqueDe, resumeEpoque, sentir, type Epoque } from '../globe/epoque'; // ce qui existe selon la date
import { SOURCE_RELIEF, fenetreRelief, poserTuileRelief, type GrilleRelief } from '../globe/relief'; // relief réel
import { styliserAvecEau } from '../globe/sol'; // sol redessiné
import { distanceKm, longueurKm, texteDistance, type Point } from '../globe/mesure'; // outil de mesure
import { construireMaillage, pointEcran, rhoMax } from '../globe/maillage'; // maillage du globe vu de face
import { FENETRE, TAILLE_TUILE, colonne, ligne, fenetre as fenetreTuiles, niveauTuiles, NIVEAU_MIN, SOURCES, SOURCE_DONNEES, SOURCE_SOL, NIVEAU_DONNEES, type Fenetre } from '../globe/tuiles'; // tuiles satellite
import { choisirCarte, comparer, corriger, decalerMois, enTexte, grilleMois, maintenant, type Instant } from '../globe/date'; // date du monde
import { openDialog, closeTopDialog } from '../ui/dialogs'; // fenêtres

type Pays = Feature & { id?: string | number }; // un pays : forme + code numérique ONU

const vueGardee = lireVue(localStorage.getItem('globe.vue')); // vue de la dernière fois (null au tout premier lancement)
let vue: VueGlobe = vueGardee ?? { lon: 10, lat: 30, zoom: 1 }; // vue courante
let pays: Pays[] = []; // pays détaillés (50 m), au repos
let frontieres: MultiLineString | null = null; // frontières détaillées
let paysLeger: Pays[] = []; // pays simplifiés (110 m), pendant le geste
let frontieresLeger: MultiLineString | null = null; // frontières simplifiées
let actuel: { leger: Pays[]; frontLeger: MultiLineString; pays: Pays[]; front: MultiLineString } | null = null; // frontières actuelles (world-atlas)
let anneesHisto: number[] | null = null; // années des cartes historiques disponibles
const histoire = new Map<number, { pays: Pays[]; front: MultiLineString }>(); // cartes historiques déjà chargées
let instant: Instant | null = readDate(); // date choisie (null = suivre l'heure du moment)
let jeton = 0; // numéro de la dernière demande de carte (évite les mélanges)
const regionsCache = new Map<string, Pays[]>(); // régions déjà chargées, par code de pays (2 lettres)
let regionsDemandees = ''; // code du pays dont on charge les régions
let regionsPays: Pays[] = []; // régions du pays au centre (vide si pas encore chargées)
let regionCentre: Pays | null = null; // région au centre de l'écran
const masqueEau = { canvas: document.createElement('canvas'), tex: null as unknown as THREE.CanvasTexture }; // masque de l'eau (même disposition que la mosaïque, pour le shader d'eau)
const mosaique = { canvas: document.createElement('canvas'), tex: null as unknown as THREE.CanvasTexture }; // tuiles satellite assemblées (fenêtre courante)
const ancienne = { canvas: document.createElement('canvas'), tex: null as unknown as THREE.CanvasTexture, plein: false }; // fenêtre précédente, gardée à l'écran le temps que la nouvelle arrive
const solsRendus = new Map<string, { couleur: ImageData; eau: ImageData; avecEau: boolean }>(); // tuiles de sol déjà redessinées (clé z/x/y)
const tuilesLoties = new Set<string>(); // tuiles de la fenêtre courante déjà posées (clé x/y)
const imagesTuiles = new Map<string, HTMLImageElement>(); // tuiles déjà demandées (clé z/x/y)
let fenetreCourante: Fenetre | null = null; // fenêtre de tuiles montrée
let source = 0; // numéro de la source de tuiles satellite utilisée (SOURCES)
let modeSol = false; // de près, le sol est redessiné d'après OpenStreetMap (sinon image satellite)
let epoque: Epoque = EPOQUE_ACTUELLE; // époque de la date du monde (bâti, cultures, soleil, saison)
let vueInc: VueInclinee | null = null; // vue inclinée du sol (créée avec la 3D)
let inclineeActive = false; // la vue inclinée est celle qui est dessinée en ce moment
let relief: GrilleRelief | null = null; // altitudes de la zone
let versionRelief = 0; // change à chaque tuile de relief reçue
let eauPresente = false; // de l'eau est visible dans la fenêtre courante : le shader d'eau est animé
let modeSolEchec = false; // OpenStreetMap injoignable : on reste sur le satellite

// Source de tuiles en cours.
function sourceActive() {
  return modeSol ? SOURCE_SOL : SOURCES[source]; // sol redessiné ou satellite
}
let tuilesEchec = 0; // tuiles qui ont échoué dans la fenêtre courante
let repli = false; // le shader a échoué : on utilise une matière simple (photo seule)
let tuilesPosees = 0; // nombre de tuiles posées dans la fenêtre courante
let villes: Ville[] = []; // grandes villes (chargées au premier besoin)
const localites = new Map<string, Ville[]>(); // localités par carré de 5° (dernier niveau), chargées à la demande
let villesDemandees = false; // chargement des villes lancé ?
let carteHistorique = false; // la carte montrée est une carte historique (pas de villes modernes)
let enGeste = false; // un geste est-il en cours ? (dessin léger)
let minuteurRepos: number | undefined; // minuteur du dessin net
let position: { lon: number; lat: number } | null = null; // position réelle de l'utilisateur
let paysCentre: Pays | null = null; // pays au centre de l'écran
let dernierCalcul = 0; // date du dernier calcul du pays central
let dessinPrevu = false; // un dessin est-il déjà demandé ?
let canvas: HTMLCanvasElement; // zone de dessin nette (2D), visible au repos
let glCanvas: HTMLCanvasElement; // zone 3D, visible pendant le geste
let gl: { rend: THREE.WebGLRenderer; scene: THREE.Scene; cam: THREE.OrthographicCamera; maille: THREE.Mesh; points: THREE.Group; matiere: THREE.ShaderMaterial; objets: ReturnType<typeof creerObjets> } | null = null; // scène 3D (null = indisponible)
const propsTuiles = new Map<string, Prop[]>(); // objets de chaque tuile de données lue (clé « x/y »)
const tuilesLues = new Set<string>(); // tuiles de données déjà lues (ou en cours)
const fileDonnees: { x: number; y: number }[] = []; // tuiles de données à télécharger
let actifsDonnees = 0; // téléchargements de données en cours
let donneesBloquees = false; // la lecture des pixels est refusée (tuile non lisible)
let mesureActive = false; // l'outil de mesure est-il actif ?
let mesurePoints: Point[] = []; // points posés par l'outil de mesure
let info: HTMLElement; // ligne d'information
const noms = new Intl.DisplayNames(['fr'], { type: 'region' }); // noms de pays en français

// Lit une variable CSS (couleur du thème) avec une valeur de secours.
function couleur(nom: string, secours: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(nom).trim() || secours; // thème actuel
}

// Rayon du globe à l'écran (pixels), zoom compris.
// Zoom maximal de l'écran actuel (largeur = 50 km).
function zoomMax(): number {
  return zoomMaxPour(canvas.clientWidth, canvas.clientHeight); // selon la taille de la zone
}

function rayon(): number {
  if (vue.zoom > zoomMax()) vue = { ...vue, zoom: zoomMax() }; // écran redimensionné : on reste dans la limite
  return (Math.min(canvas.clientWidth, canvas.clientHeight) / 2) * 0.92 * vue.zoom; // 92 % de la zone au zoom 1
}

// Projection orthographique centrée sur la vue.
function projection() {
  return geoOrthographic()
    .translate([canvas.clientWidth / 2, canvas.clientHeight / 2]) // centre de la zone
    .scale(rayon()) // taille
    .rotate([-vue.lon, -vue.lat]) // oriente le globe
    .clipAngle(90); // cache la face arrière
}

// Nom d'un pays : français pour les frontières actuelles, nom de la carte pour les cartes historiques ; '' si sans nom.
function nomDe(p: Pays): string {
  if (p.properties && 'n' in p.properties) return String(p.properties.n ?? ''); // carte historique
  const anglais = String(p.properties?.name ?? ''); // nom de secours
  try {
    const alpha2 = numericToAlpha2(String(p.id).padStart(3, '0')); // ex. 250 → FR
    return alpha2 ? (noms.of(alpha2) ?? anglais) : anglais; // nom français
  } catch {
    return anglais; // repli
  }
}

// Trouve le pays sous le centre de l'écran (sans bloquer le geste : au plus tous les 120 ms).
function chercherPaysCentre(): void {
  const maintenant = performance.now(); // heure
  if (maintenant - dernierCalcul < 120) return; // trop tôt
  dernierCalcul = maintenant; // note le calcul
  if (enGeste) return; // pas de calcul pendant le geste
  paysCentre = nommerPays(vue.zoom) ? (pays.find((p) => nomDe(p) !== '' && geoContains(p, [vue.lon, vue.lat])) ?? null) : null; // pays ou rien
  chercherRegions(); // régions du pays au centre
  if (!villesDemandees && !carteHistorique && vue.zoom >= 3) void chargerVilles(); // de près : va chercher les villes
  if (!carteHistorique && vue.zoom >= 40 && canvas.clientWidth > 0) {
    const rho = rhoMax(rayon(), Math.hypot(canvas.clientWidth, canvas.clientHeight) / 2); // angle visible
    for (const cle of carresVisibles(vue.lon, vue.lat, rho)) if (!localites.has(cle)) void chargerCarre(cle); // carrés manquants
  }
}

// Code à 2 lettres du pays au centre quand on est sur les frontières actuelles (sinon '').
function codePaysCentre(): string {
  if (!paysCentre || 'n' in (paysCentre.properties ?? {})) return ''; // cartes historiques : pas de régions
  try {
    return numericToAlpha2(String(paysCentre.id).padStart(3, '0')) ?? ''; // ex. 250 → FR
  } catch {
    return ''; // code inconnu
  }
}

// Charge (une fois) les régions du pays au centre et trouve celle qui est au centre.
function chercherRegions(): void {
  const code = montrerRegions(vue.zoom) ? codePaysCentre() : ''; // pays dont on veut les régions
  if (!code) {
    regionsPays = []; // rien à montrer
    regionCentre = null;
    return;
  }
  const connues = regionsCache.get(code); // déjà chargées ?
  if (connues) {
    regionsPays = connues; // les utilise
    regionCentre = connues.find((p) => geoContains(p, [vue.lon, vue.lat])) ?? null; // région au centre
  } else if (regionsDemandees !== code) {
    regionsDemandees = code; // évite un double chargement
    regionsPays = []; // pas encore
    regionCentre = null;
    void chargerRegions(code); // va les chercher
  }
}

// Télécharge les régions d'un pays (petit fichier, gardé pour le hors ligne par le service worker).
async function chargerRegions(code: string): Promise<void> {
  try {
    const topo = (await (await fetch(`${import.meta.env.BASE_URL}regions/${code}.json`)).json()) as Topology; // fichier du pays
    regionsCache.set(code, (feature(topo, topo.objects.regions) as unknown as FeatureCollection).features as Pays[]); // régions
  } catch {
    regionsCache.set(code, []); // pas de régions connues pour ce pays (ou réseau absent)
  }
  regionsDemandees = ''; // terminé
  dernierCalcul = 0; // recalcule
  demander(); // redessine
}

// Flèches circulaires clignotantes sur les cases dont les tuiles ne sont pas encore chargées (une couche HTML, animée par le style).
let coucheAttente: HTMLDivElement | null = null; // couche posée sur le globe
const iconesAttente: HTMLSpanElement[] = []; // flèches réutilisées

// Montre une flèche à chaque point donné (pixels CSS) ; taille en pixels. Liste vide : tout cacher.
function montrerAttente(points: { x: number; y: number }[], taille: number): void {
  if (!coucheAttente) {
    coucheAttente = document.createElement('div'); // première utilisation
    coucheAttente.className = 'globe-attente';
    coucheAttente.setAttribute('aria-hidden', 'true');
    canvas.parentElement!.appendChild(coucheAttente);
  }
  while (iconesAttente.length < points.length) {
    const s = document.createElement('span'); // nouvelle flèche
    s.textContent = '↻'; // double flèche circulaire
    coucheAttente.appendChild(s);
    iconesAttente.push(s);
  }
  iconesAttente.forEach((s, i) => {
    const p = points[i]; // point de cette flèche
    s.style.display = p ? 'block' : 'none'; // cachée s'il n'y a plus de case en attente
    if (p) { s.style.left = `${p.x}px`; s.style.top = `${p.y}px`; s.style.fontSize = `${taille}px`; s.style.marginLeft = `${-taille / 2}px`; s.style.marginTop = `${-taille / 2}px`; s.style.width = `${taille}px`; s.style.height = `${taille}px`; s.style.lineHeight = `${taille}px`; } // place
  });
}

// Redessine le globe.
function dessiner(): void {
  dessinPrevu = false; // la demande est traitée
  const dpr = window.devicePixelRatio || 1; // netteté
  const w = canvas.clientWidth; // largeur CSS
  const h = canvas.clientHeight; // hauteur CSS
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr); // taille réelle
    canvas.height = Math.round(h * dpr);
  }
  const g = canvas.getContext('2d', { alpha: true });
  if (!g || w === 0) return; // rien à faire
  g.setTransform(dpr, 0, 0, dpr, 0, 0); // coordonnées CSS
  g.clearRect(0, 0, w, h); // efface
  const projGlobe = projection(); // projection du globe
  const proj = inclineeActive && vueInc ? ((p: [number, number]) => vueInc!.projeter(p[0], p[1])) as typeof projGlobe : projGlobe; // en vue inclinée : la caméra du sol
  const chemin = inclineeActive ? ((() => null) as unknown as ReturnType<typeof geoPath>) : geoPath(projGlobe, g); // tracé sur le canevas (inutile en vue inclinée)
  const texte = couleur('--text', '#e8e8e8'); // couleur du texte
  // Fond (seulement sans 3D : sinon la photo du globe est dessous).
  if (!gl || repli) {
    g.beginPath();
    chemin({ type: 'Sphere' });
    g.fillStyle = '#12202b';
    g.fill();
  }
  // Quadrillage (seulement au repos).
  if ((!gl || repli) && !enGeste) {
    g.beginPath();
    chemin(geoGraticule10());
    g.strokeStyle = 'rgba(255,255,255,0.07)';
    g.lineWidth = 0.6;
    g.stroke();
  }
  const terres = enGeste && paysLeger.length ? paysLeger : pays; // détail selon le geste
  const bords = enGeste && paysLeger.length ? frontieresLeger : frontieres; // idem
  // Terres.
  if (!gl || repli) {
    g.beginPath();
    for (const p of terres) chemin(p as GeoPermissibleObjects);
    g.fillStyle = '#4b5a46';
    g.fill();
  }
  // Frontières.
  if (bords) {
    g.beginPath();
    chemin(bords);
    g.strokeStyle = gl && !repli ? 'rgba(255,255,255,0.6)' : 'rgba(235,235,225,0.55)';
    g.lineWidth = 0.8;
    g.stroke();
  }
  // Régions du pays au centre (de très près).
  if (regionsPays.length > 0) {
    g.beginPath();
    for (const p of regionsPays) chemin(p as GeoPermissibleObjects);
    g.strokeStyle = 'rgba(255,255,255,0.4)';
    g.lineWidth = 0.8;
    g.stroke();
    if (regionCentre) {
      g.beginPath();
      chemin(regionCentre as GeoPermissibleObjects);
      g.fillStyle = 'rgba(255,255,255,0.12)';
      g.fill();
      g.strokeStyle = '#ffffff';
      g.lineWidth = 1.6;
      g.stroke();
    }
  }
  // Pays au centre : frontière mise en valeur.
  if (paysCentre && nomDe(paysCentre)) {
    g.beginPath();
    chemin(paysCentre as GeoPermissibleObjects);
    g.fillStyle = 'rgba(255,255,255,0.10)';
    g.fill();
    g.strokeStyle = '#f2e6b8';
    g.lineWidth = 2;
    g.stroke();
  }
  // Point bleu : position réelle (seulement sur la face visible).
  if (position && (!gl || repli || inclineeActive)) {
    const pt = proj([position.lon, position.lat]);
    const visible = angleDuCentre(position) < 90;
    if (pt && visible) {
      g.beginPath();
      g.arc(pt[0], pt[1], 9, 0, Math.PI * 2);
      g.fillStyle = 'rgba(66,133,244,0.3)'; // halo
      g.fill();
      g.beginPath();
      g.arc(pt[0], pt[1], 5, 0, Math.PI * 2);
      g.fillStyle = '#4285f4';
      g.fill();
      g.strokeStyle = '#ffffff';
      g.lineWidth = 2;
      g.stroke();
    }
  }
  // Grandes villes (de près, frontières actuelles seulement).
  const dernier = vue.zoom >= 40; // dernier niveau : on utilise les localités détaillées
  if (!carteHistorique && (dernier || villes.length > 0)) {
    const seuil = dernier ? seuilLocalites(vue.zoom) : seuilPopulation(vue.zoom); // population minimale à ce zoom
    const candidates: { x: number; y: number; nom: string; pop: number; capitale: boolean; prioritaire?: boolean }[] = []; // villes à placer
    let liste: Ville[] = villes; // grandes villes par défaut
    if (dernier) {
      liste = []; // localités des carrés visibles seulement
      for (const cle of carresVisibles(vue.lon, vue.lat, rhoMax(rayon(), Math.hypot(w, h) / 2))) liste = liste.concat(localites.get(cle) ?? []); // carrés chargés
    }
    for (const v of liste) {
      if (v[3] < seuil && !(v[4] && vue.zoom >= 6)) continue; // trop petite (les capitales passent dès le zoom pays)
      if (angleDuCentre({ lon: v[0], lat: v[1] }) >= 90) continue; // face cachée
      const pt = proj([v[0], v[1]]); // position à l'écran
      if (pt) candidates.push({ x: pt[0], y: pt[1], nom: v[2], pop: v[3], capitale: v[4] === 1 }); // candidate
    }
    if (dernier && position) {
      // Les localités les plus proches de la position du joueur (à moins de 30 pixels, au plus 4) sont nommées en priorité.
      const moi = proj([position.lon, position.lat]); // position du joueur à l'écran
      if (moi) {
        candidates
          .map((c) => ({ c, d: Math.hypot(c.x - moi[0], c.y - moi[1]) })) // distance au joueur
          .filter((o) => o.d < 30)
          .sort((p, q) => p.d - q.d)
          .slice(0, 4)
          .forEach((o) => { o.c.prioritaire = true; }); // à nommer en premier
      }
    }
    g.font = '500 12px system-ui, sans-serif'; // police des noms
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    const petit = vue.zoom >= 80; // très près : noms un peu plus petits pour en loger davantage
    g.font = `500 ${petit ? 11 : 12}px system-ui, sans-serif`; // police des noms
    const posees = placerEtiquettes(candidates, (nom) => g.measureText(nom).width, w, h, [{ x0: w / 2 - 110, y0: 8, x1: w / 2 + 110, y1: 72 }], { hauteur: petit ? 12 : 14, marge: petit ? 2 : 4 }); // noms placés sans collision
    // Tous les points sont dessinés, même sans nom, pour que chaque localité reste visible.
    for (const e of candidates) {
      const rayonPoint = e.capitale ? 4.5 : e.pop >= 1000 ? 4 : 3; // plus gros pour les grandes villes
      g.beginPath();
      g.arc(e.x, e.y, rayonPoint, 0, Math.PI * 2); // le point de la ville
      g.fillStyle = e.capitale ? '#f2e6b8' : '#ffffff';
      g.fill();
      g.lineWidth = 1.5;
      g.strokeStyle = 'rgba(0,0,0,0.75)';
      g.stroke();
    }
    // Puis les noms qui ont trouvé une place.
    for (const e of posees) {
      const dy = (petit ? 6 : 7) + 3; // décalage vertical pour les noms au-dessus ou en dessous
      const alignement: Record<string, CanvasTextAlign> = { droite: 'left', gauche: 'right', haut: 'center', bas: 'center', hautDroite: 'left', basDroite: 'left', hautGauche: 'right', basGauche: 'right' }; // alignement du texte selon le côté
      const decX: Record<string, number> = { droite: 8, gauche: -8, haut: 0, bas: 0, hautDroite: 2, basDroite: 2, hautGauche: -2, basGauche: -2 }; // décalage horizontal
      const decY: Record<string, number> = { droite: 0, gauche: 0, haut: -(dy + 1), bas: dy + 1, hautDroite: -dy, hautGauche: -dy, basDroite: dy, basGauche: dy }; // décalage vertical
      g.textAlign = alignement[e.cote]; // alignement
      const tx = e.x + decX[e.cote]; // position du texte
      const ty = e.y + decY[e.cote];
      g.lineWidth = 3; // contour sombre du nom
      g.strokeText(e.nom, tx, ty);
      g.fillStyle = texte;
      g.fillText(e.nom, tx, ty); // le nom
    }
    g.textBaseline = 'alphabetic'; // remet la valeur par défaut
  }
  // Cases hexagonales (1 km de centre à centre), quand l'écran fait 25 km de large ou moins ; chacune résume la carte OpenStreetMap en pictogrammes.
  const largeurKm = (w * 6371) / rayon(); // largeur de l'écran en km
  byId('globe-attrib').textContent = largeurKm <= LARGEUR_HEXAS_KM ? ` · ${sentir(epoque)} · Carte : © contributeurs d’OpenStreetMap, adaptée à l’époque (${resumeEpoque(epoque)}).` : ''; // attribution et époque
  if (largeurKm <= LARGEUR_HEXAS_KM) {
    const hauteurKm = (h * 6371) / rayon(); // hauteur de l'écran en km
    if (!enGeste && (rayon() * 0.5774) / 6371 >= 12) demanderDonnees(largeurKm * 1.5, hauteurKm * 1.7); // tuiles de données de la zone visible (seulement si les cases sont assez grandes)
    // En vue inclinée, le sol visible est plus large et plus profond que l'écran vu de dessus (surtout vers le nord).
    const cases = inclineeActive ? hexasVisibles(vue.lon, vue.lat + (0.9 * hauteurKm) / 111.195, largeurKm * 1.5, hauteurKm * 1.7) : hexasVisibles(vue.lon, vue.lat, largeurKm / 2, hauteurKm / 2); // cases visibles
    g.lineWidth = 1; // trait fin
    g.strokeStyle = 'rgba(255,255,255,0.55)'; // blanc translucide
    g.beginPath();
    for (const hx of inclineeActive ? [] : cases) { // en vue inclinée, les contours sont dessinés en 3D (cachés derrière les reliefs)
      const pts = sommetsHexa(hx).map((s) => proj(s)); // sommets à l'écran
      if (pts.some((p) => !p)) continue; // case hors du globe
      if (inclineeActive && pts.every((p) => p![0] < -40 || p![0] > w + 40 || p![1] < -40 || p![1] > h + 40)) continue; // case hors de l'écran
      pts.forEach((p, i) => (i === 0 ? g.moveTo(p![0], p![1]) : g.lineTo(p![0], p![1]))); // contour
      g.closePath();
    }
    g.stroke(); // tout d'un coup
    // Cases dont le sol ou les objets ne sont pas encore chargés : flèche circulaire clignotante.
    const attente: { x: number; y: number }[] = []; // positions des flèches
    if (inclineeActive && vueInc && fenetreCourante && !enGeste) {
      const f = fenetreCourante; // fenêtre de tuiles du sol
      const donneesVoulues = (rayon() * 0.5774) / 6371 >= 12 && !donneesBloquees; // les objets sont-ils demandés à ce zoom ?
      for (const hx of cases) {
        const c = centreHexa(hx); // centre de la case
        if (!vueInc.contient(c.lon, c.lat)) continue; // hors du sol dessiné
        const pc = proj([c.lon, c.lat]); // à l'écran
        if (!pc || pc[0] < 0 || pc[0] > w || pc[1] < 0 || pc[1] > h) continue; // hors de l'écran
        const solOk = tuilesLoties.has(`${Math.floor(colonne(c.lon, f.z))}/${Math.floor(ligne(c.lat, f.z))}`); // tuile du sol posée ?
        const objetsOk = !donneesVoulues || propsTuiles.has(`${Math.floor(colonne(c.lon, NIVEAU_DONNEES))}/${Math.floor(ligne(c.lat, NIVEAU_DONNEES))}`); // tuile des objets lue ?
        if (!solOk || !objetsOk) attente.push({ x: pc[0], y: pc[1] }); // case en attente
      }
    }
    if (coucheAttente) coucheAttente.style.display = ''; // visible au repos
    montrerAttente(attente, Math.max(14, Math.min(40, (rayon() * 0.5774) / 6371 * 0.7))); // flèches (ou rien)
  } else {
    montrerAttente([], 20); // pas de cases : rien à signaler
  }
  // Outil de mesure : ligne (grand cercle) entre les points posés, distance de chaque segment et total.
  if (mesurePoints.length > 0) {
    g.lineWidth = 2.5; // trait
    g.strokeStyle = '#ffd24a'; // jaune bien visible
    g.setLineDash([8, 5]); // pointillés
    for (let i = 1; i < mesurePoints.length; i++) {
      g.beginPath();
      if (inclineeActive) {
        // Vue inclinée : le segment est découpé en petits pas qui suivent le relief.
        for (let s = 0; s <= 24; s++) {
          const f = s / 24; // avancement sur le segment
          const pp = proj([mesurePoints[i - 1].lon + (mesurePoints[i].lon - mesurePoints[i - 1].lon) * f, mesurePoints[i - 1].lat + (mesurePoints[i].lat - mesurePoints[i - 1].lat) * f]); // point à l'écran
          if (pp) (s === 0 ? g.moveTo(pp[0], pp[1]) : g.lineTo(pp[0], pp[1])); // trace
        }
      } else {
        chemin({ type: 'LineString', coordinates: [[mesurePoints[i - 1].lon, mesurePoints[i - 1].lat], [mesurePoints[i].lon, mesurePoints[i].lat]] }); // segment
      }
      g.stroke();
    }
    g.setLineDash([]); // trait plein pour les points
    g.font = '600 13px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'bottom';
    mesurePoints.forEach((p, i) => {
      if (angleDuCentre(p) >= 90) return; // face cachée
      const s = proj([p.lon, p.lat]); // position à l'écran
      if (!s) return;
      g.beginPath();
      g.arc(s[0], s[1], 5, 0, Math.PI * 2); // le point
      g.fillStyle = '#ffd24a';
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = 'rgba(0,0,0,0.8)';
      g.stroke();
      if (i > 0) {
        const m = proj([(p.lon + mesurePoints[i - 1].lon) / 2, (p.lat + mesurePoints[i - 1].lat) / 2]); // milieu approximatif du segment
        if (m) {
          const txt = texteDistance(distanceKm(mesurePoints[i - 1], p)); // distance du segment
          g.lineWidth = 4;
          g.strokeStyle = 'rgba(0,0,0,0.8)';
          g.strokeText(txt, m[0], m[1] - 6);
          g.fillStyle = '#ffd24a';
          g.fillText(txt, m[0], m[1] - 6);
        }
      }
    });
    if (mesurePoints.length > 1) {
      const total = `Total : ${texteDistance(longueurKm(mesurePoints))}`; // longueur totale
      g.font = '700 15px system-ui, sans-serif';
      g.lineWidth = 4;
      g.strokeStyle = 'rgba(0,0,0,0.8)';
      g.strokeText(total, w / 2, h - 36);
      g.fillStyle = '#ffd24a';
      g.fillText(total, w / 2, h - 36);
    }
    g.textBaseline = 'alphabetic'; // remet la valeur par défaut
  }
  // Échelle (en bas à gauche), dès le niveau pays.
  if (nommerPays(vue.zoom)) {
    const e = echelle(rayon()); // longueur ronde et sa largeur en pixels
    const x0 = 16; // départ de la barre
    const y0 = h - 18; // hauteur de la barre
    g.beginPath();
    g.moveTo(x0, y0 - 6);
    g.lineTo(x0, y0);
    g.lineTo(x0 + e.px, y0);
    g.lineTo(x0 + e.px, y0 - 6);
    g.lineWidth = 4;
    g.strokeStyle = 'rgba(0,0,0,0.7)'; // contour sombre
    g.stroke();
    g.lineWidth = 2;
    g.strokeStyle = '#ffffff';
    g.stroke();
    g.font = '600 12px system-ui, sans-serif';
    g.textAlign = 'left';
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(0,0,0,0.7)';
    g.strokeText(e.texte, x0, y0 - 10);
    g.fillStyle = texte;
    g.fillText(e.texte, x0, y0 - 10);
  }
  // Nom du pays en haut.
  if (paysCentre && nomDe(paysCentre)) {
    g.font = '600 20px system-ui, sans-serif';
    g.textAlign = 'center';
    g.lineWidth = 4;
    g.strokeStyle = 'rgba(0,0,0,0.7)';
    g.strokeText(nomDe(paysCentre), w / 2, 34);
    g.fillStyle = texte;
    g.fillText(nomDe(paysCentre), w / 2, 34);
    const nomRegion = regionCentre ? String(regionCentre.properties?.n ?? '') : ''; // nom de la région
    if (nomRegion) {
      g.font = '500 16px system-ui, sans-serif';
      g.lineWidth = 3;
      g.strokeText(nomRegion, w / 2, 58);
      g.fillText(nomRegion, w / 2, 58);
    }
  }
}

// Distance angulaire (degrés) entre un point et le centre de la vue.
function angleDuCentre(p: { lon: number; lat: number }): number {
  if (inclineeActive) return 0; // vue inclinée : tout est du bon côté
  const r = Math.PI / 180; // degrés → radians
  const c = Math.sin(vue.lat * r) * Math.sin(p.lat * r) + Math.cos(vue.lat * r) * Math.cos(p.lat * r) * Math.cos((p.lon - vue.lon) * r); // cosinus de l'angle
  return Math.acos(Math.min(1, Math.max(-1, c))) / r; // angle en degrés
}

// Matière du globe : photo du monde, et par-dessus, les tuiles satellite de la zone visée (calculées par pixel dans le shader).
function faireMatiere(): THREE.ShaderMaterial {
  const sombre = new THREE.DataTexture(new Uint8Array([18, 32, 43, 255]), 1, 1); // 1 pixel bleu nuit en attendant la photo
  sombre.needsUpdate = true;
  mosaique.canvas.width = FENETRE * TAILLE_TUILE; // la mosaïque est un carré de tuiles
  mosaique.canvas.height = FENETRE * TAILLE_TUILE;
  mosaique.tex = new THREE.CanvasTexture(mosaique.canvas); // texture de la mosaïque
  mosaique.tex.colorSpace = THREE.SRGBColorSpace; // couleurs correctes
  mosaique.tex.generateMipmaps = false; // pas de mipmaps : la fenêtre change souvent
  mosaique.tex.minFilter = THREE.LinearFilter; // lissage simple
  masqueEau.canvas.width = FENETRE * TAILLE_TUILE; // le masque de l'eau a la taille de la mosaïque
  masqueEau.canvas.height = FENETRE * TAILLE_TUILE;
  masqueEau.tex = new THREE.CanvasTexture(masqueEau.canvas);
  masqueEau.tex.generateMipmaps = false;
  masqueEau.tex.minFilter = THREE.LinearFilter;
  ancienne.canvas.width = FENETRE * TAILLE_TUILE; // même taille pour l'ancienne mosaïque
  ancienne.canvas.height = FENETRE * TAILLE_TUILE;
  ancienne.tex = new THREE.CanvasTexture(ancienne.canvas); // texture de l'ancienne mosaïque
  ancienne.tex.colorSpace = THREE.SRGBColorSpace;
  ancienne.tex.generateMipmaps = false;
  ancienne.tex.minFilter = THREE.LinearFilter;
  return new THREE.ShaderMaterial({
    uniforms: { uLod: { value: 0 }, uPhoto: { value: sombre }, uDetail: { value: mosaique.tex }, uBornes: { value: new THREE.Vector4(0, 1, 0, 1) }, uActif: { value: 0 }, uVieux: { value: ancienne.tex }, uBornesVieux: { value: new THREE.Vector4(0, 1, 0, 1) }, uActifVieux: { value: 0 } }, // textures, limites, interrupteurs (nouvelle et ancienne mosaïque)
    vertexShader: `
      attribute vec3 dir; // direction du point sur le globe (calculée côté JavaScript)
      varying vec3 vDir; // transmise au fragment
      void main() {
        vDir = dir; // direction du point
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); // la position est déjà en pixels à l'écran
      }`,
    side: THREE.DoubleSide, // pas de face cachée à gérer
    depthTest: false, // tout est dans un même plan
    depthWrite: false,
    fragmentShader: `
      uniform sampler2D uPhoto; // photo du monde
      uniform sampler2D uDetail; // mosaïque de tuiles
      uniform vec4 uBornes; // ouest, est, sud, nord (radians, Mercator)
      uniform float uActif; // 1 si la mosaïque est utilisée
      uniform sampler2D uVieux; // ancienne mosaïque
      uniform vec4 uBornesVieux; // ses limites
      uniform float uActifVieux; // 1 si on la garde encore
      uniform float uLod; // niveau de détail de la photo (réduction à l'écran)
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir); // direction
        float lon = atan(-d.z, d.x); // longitude
        float latBrute = asin(clamp(d.y, -1.0, 1.0)); // latitude
        vec4 c = textureLod(uPhoto, vec2(0.5 + lon / 6.2831853, 0.5 + latBrute / 3.14159265), uLod); // photo du monde (niveau de détail imposé : pas de couture)
        float lat = clamp(latBrute, -1.48, 1.48); // latitude bornée avant les pôles (Mercator)
        float y = log(tan(0.78539816 + lat * 0.5)); // ordonnée de Mercator
        vec2 qv = vec2((lon - uBornesVieux.x) / (uBornesVieux.y - uBornesVieux.x), (y - uBornesVieux.z) / (uBornesVieux.w - uBornesVieux.z)); // position dans l'ancienne mosaïque
        float mv = uActifVieux * step(0.0, qv.x) * step(qv.x, 1.0) * step(0.0, qv.y) * step(qv.y, 1.0); // 1 si le point est dans l'ancienne mosaïque
        vec4 tv = texture2D(uVieux, clamp(qv, 0.0, 1.0)); // lecture sans condition (compatible avec tous les pilotes)
        c.rgb = mix(c.rgb, tv.rgb, tv.a * mv); // ancienne mosaïque sous la nouvelle
        vec2 q = vec2((lon - uBornes.x) / (uBornes.y - uBornes.x), (y - uBornes.z) / (uBornes.w - uBornes.z)); // position dans la mosaïque
        float m = uActif * step(0.0, q.x) * step(q.x, 1.0) * step(0.0, q.y) * step(q.y, 1.0); // 1 si le point est dans la mosaïque
        vec4 t = texture2D(uDetail, clamp(q, 0.0, 1.0)); // pixel de la mosaïque
        c.rgb = mix(c.rgb, t.rgb, t.a * m); // par-dessus la photo là où la tuile est arrivée
        gl_FragColor = vec4(c.rgb, 1.0); // couleur finale
        #include <colorspace_fragment>
      }`,
  });
}

// Prépare la scène 3D : un maillage déjà projeté en pixels (même projection que le dessin 2D), vu par une caméra orthographique.
function creerGL(): void {
  try {
    const rend = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, alpha: true }); // moteur
    rend.debug.onShaderError = (g, _p, _vs, fs) => replier(g.getShaderInfoLog(fs) ?? 'shader'); // si la carte graphique refuse le shader : repli
    const scene = new THREE.Scene(); // scène
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 4000); // caméra sans perspective
    cam.position.z = 2000; // recule assez pour voir les objets en hauteur
    const matiere = faireMatiere(); // photo du globe + tuiles satellite de près
    const maille = new THREE.Mesh(new THREE.BufferGeometry(), matiere); // le globe vu de face
    maille.frustumCulled = false; // la géométrie change à chaque image
    const points = new THREE.Group(); // point bleu (halo blanc + disque)
    const halo = new THREE.Mesh(new THREE.CircleGeometry(8, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false })); // contour blanc
    const disque = new THREE.Mesh(new THREE.CircleGeometry(6, 24), new THREE.MeshBasicMaterial({ color: 0x4285f4, depthTest: false })); // disque bleu
    disque.position.z = 0.5; // devant le halo
    points.add(halo, disque);
    points.position.z = 1; // devant le globe
    points.visible = false; // caché tant qu'on ne connaît pas la position
    maille.renderOrder = 0;
    const objets = creerObjets(6000); // arbres, maisons… en 3D
    vueInc = new VueInclinee(mosaique.tex, masqueEau.tex); // vue inclinée du sol
    vueInc.scene.add(objets.groupe);
    scene.add(maille, points);
    gl = { rend, scene, cam, maille, points, matiere, objets };
    chargerPhoto(); // texture du globe
  } catch {
    gl = null; // pas de WebGL : on garde le dessin 2D léger
  }
}

// Repli : la 3D ne donne rien (shader refusé ou rendu vide) : on revient au dessin 2D simple, sans photo.
function replier(message: string): void {
  if (!gl || repli) return; // déjà fait
  repli = true; // note le repli
  console.error('Rendu 3D du globe refusé :', message); // pour le diagnostic
  glCanvas.style.visibility = 'hidden'; // la 3D est cachée
  info.textContent = `Dessin simplifié (3D indisponible : ${message.replace(/\s+/g, ' ').slice(0, 80)})`; // dit pourquoi
  demander(); // redessine en 2D
}

// Charge la photo de la Terre (basse définition, NASA Blue Marble, domaine public) comme texture du globe.
function chargerPhoto(): void {
  if (!gl) return; // pas de 3D
  const matiere = gl.matiere; // matière du globe
  new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}globe/terre-2048.jpg`, (t) => {
    t.colorSpace = THREE.SRGBColorSpace; // couleurs correctes
    t.anisotropy = 4; // moins de flou en biais
    t.wrapS = THREE.RepeatWrapping; // continue de l'autre côté de la couture à 180°
    matiere.uniforms.uPhoto.value = t; // pose la photo
    demander(); // redessine avec la photo
  });
}

// Dessine une tuile arrivée dans la mosaïque, si elle fait encore partie de la fenêtre.
function poserTuile(img: HTMLImageElement, z: number, x: number, y: number): void {
  const f = fenetreCourante; // fenêtre montrée
  if (!f || f.z !== z || x < f.x0 || x >= f.x0 + f.n || y < f.y0 || y >= f.y0 + f.n) return; // tuile périmée
  const mctx = mosaique.canvas.getContext('2d')!; // dessin de la mosaïque
  if (modeSol) {
    // Sol redessiné : couleurs unies, routes et cours d'eau à leur place.
    const cleSol = `${epoque.styleCle}/${z}/${x}/${y}`; // identifiant de la tuile redessinée (selon l'époque)
    try {
      let rendu = solsRendus.get(cleSol); // déjà redessinée ? (le calcul coûte cher)
      if (!rendu) {
        const c = document.createElement('canvas'); // lecture de la tuile
        c.width = TAILLE_TUILE; c.height = TAILLE_TUILE;
        const cx = c.getContext('2d', { willReadFrequently: true })!;
        cx.drawImage(img, 0, 0, TAILLE_TUILE, TAILLE_TUILE);
        const px = styliserAvecEau(cx.getImageData(0, 0, TAILLE_TUILE, TAILLE_TUILE).data, z, x, y, epoque); // sol redessiné (textures, époque) et masque de l'eau
        let avecEau = false; // y a-t-il de l'eau dans cette tuile ?
        for (let i = 0; i < px.eau.length; i += 4 * 61) if (px.eau[i] > 40) { avecEau = true; break; }
        rendu = { couleur: new ImageData(px.couleur as Uint8ClampedArray<ArrayBuffer>, TAILLE_TUILE, TAILLE_TUILE), eau: new ImageData(px.eau as Uint8ClampedArray<ArrayBuffer>, TAILLE_TUILE, TAILLE_TUILE), avecEau };
        solsRendus.set(cleSol, rendu); // on la garde
        if (solsRendus.size > 100) solsRendus.delete(solsRendus.keys().next().value as string); // au plus 100 tuiles (environ 50 Mo)
      }
      mctx.putImageData(rendu.couleur, (x - f.x0) * TAILLE_TUILE, (y - f.y0) * TAILLE_TUILE); // à sa place
      masqueEau.canvas.getContext('2d')!.putImageData(rendu.eau, (x - f.x0) * TAILLE_TUILE, (y - f.y0) * TAILLE_TUILE); // et son masque d'eau
      masqueEau.tex.needsUpdate = true;
      if (rendu.avecEau) eauPresente = true; // l'eau sera animée
    } catch {
      modeSolEchec = true; // lecture refusée : retour au satellite
      demander();
      return;
    }
  } else {
    mctx.drawImage(img, (x - f.x0) * TAILLE_TUILE, (y - f.y0) * TAILLE_TUILE, TAILLE_TUILE, TAILLE_TUILE); // à sa place
  }
  mosaique.tex.needsUpdate = true; // la carte graphique reprend la mosaïque
  tuilesPosees++; // une de plus
  tuilesLoties.add(`${x}/${y}`); // pour les cases en attente
  if (tuilesPosees === 1) info.textContent = modeSol ? 'Sol redessiné d’après OpenStreetMap.' : `Image satellite : ${SOURCES[source].nom}.`; // source affichée
  if (tuilesPosees >= f.tuiles.length && gl) gl.matiere.uniforms.uActifVieux.value = 0; // fenêtre complète : on lâche l'ancienne
}

// Le centre de la vue est-il encore bien à l'intérieur de la fenêtre (au moins une tuile de marge) ?
function gardeFenetre(f: Fenetre): boolean {
  const total = 2 ** f.z; // tuiles par côté
  const cx = colonne(vue.lon, f.z); // colonne du centre
  const cy = ligne(vue.lat, f.z); // ligne du centre
  const margeX = f.x0 === 0 || f.x0 + f.n >= total ? 0 : 1; // pas de marge contre le bord du monde
  const margeY = f.y0 === 0 || f.y0 + f.n >= total ? 0 : 1;
  return cx >= f.x0 + margeX && cx < f.x0 + f.n - margeX && cy >= f.y0 + margeY && cy < f.y0 + f.n - margeY; // dans la zone sûre
}

// Une tuile a échoué : si presque toutes échouent, on passe à la source suivante.
function echecTuile(f: Fenetre): void {
  if (fenetreCourante !== f) return; // fenêtre périmée
  tuilesEchec++; // une de plus
  if (tuilesEchec >= 3 && tuilesPosees === 0) {
    if (modeSol) {
      modeSolEchec = true; // OpenStreetMap ne répond pas : retour au satellite
      info.textContent = 'OpenStreetMap indisponible : image satellite à la place.'; // dit ce qui se passe
      fenetreCourante = null; // on recommence la fenêtre
      demander(); // relance
    } else if (source + 1 < SOURCES.length) {
      source++; // source suivante
      info.textContent = `Tuiles indisponibles, essai avec ${SOURCES[source].nom}…`; // dit ce qui se passe
      fenetreCourante = null; // on recommence la fenêtre
      demander(); // relance
    } else {
      info.textContent = 'Tuiles satellite indisponibles (réseau ou adresse refusée) : photo de base seulement.'; // plus de source
    }
  }
}

// Lit une tuile OpenStreetMap arrivée : ses couleurs donnent les arbres, maisons… à poser (jamais la carte elle-même).
function lireTuileDonnees(img: HTMLImageElement, x: number, y: number): void {
  const c = document.createElement('canvas'); // canevas de lecture
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, 256, 256); // la tuile
  let pixels: Uint8ClampedArray;
  try { pixels = ctx.getImageData(0, 0, 256, 256).data; } catch { donneesBloquees = true; return; } // lecture refusée (tuile non autorisée)
  propsTuiles.set(`${x}/${y}`, genererProps(pixels, NIVEAU_DONNEES, x, y, epoque)); // objets de la tuile
  if (propsTuiles.size > 150) propsTuiles.delete(propsTuiles.keys().next().value as string); // garde au plus 150 tuiles
  demander(); // redessine avec les nouveaux objets
}

// Lance les téléchargements en attente (quelques-uns à la fois, par politesse envers le serveur).
function pomperDonnees(): void {
  while (actifsDonnees < 4 && fileDonnees.length > 0 && !donneesBloquees) {
    const { x, y } = fileDonnees.shift()!; // prochaine tuile
    if (tuilesLues.has(`${x}/${y}`)) continue; // déjà en cours ou lue
    tuilesLues.add(`${x}/${y}`); // le téléchargement démarre
    actifsDonnees++;
    const img = new Image(); // tuile
    img.crossOrigin = 'anonymous'; // pour lire les pixels
    img.onload = () => { actifsDonnees--; lireTuileDonnees(img, x, y); pomperDonnees(); };
    img.onerror = () => { actifsDonnees--; tuilesLues.delete(`${x}/${y}`); pomperDonnees(); window.setTimeout(demander, 4000); }; // échec : on réessaiera au prochain dessin (dans 4 s)
    img.src = SOURCE_DONNEES.url(NIVEAU_DONNEES, x, y); // télécharge
  }
}

// Demande les tuiles de données qui couvrent l'écran (largeur et hauteur en km), les plus proches du centre d'abord.
function demanderDonnees(largeurKm: number, hauteurKm: number): void {
  const dLat = hauteurKm / 2 / 111.195 + 0.01; // demi-hauteur en degrés (avec une marge)
  const dLon = largeurKm / 2 / (111.195 * Math.max(0.05, Math.cos((vue.lat * Math.PI) / 180))) + 0.01; // demi-largeur en degrés
  const x0 = Math.floor(colonne(vue.lon - dLon, NIVEAU_DONNEES)); // colonnes
  const x1 = Math.floor(colonne(vue.lon + dLon, NIVEAU_DONNEES));
  const y0 = Math.floor(ligne(vue.lat + dLat, NIVEAU_DONNEES)); // lignes
  const y1 = Math.floor(ligne(vue.lat - dLat, NIVEAU_DONNEES));
  if ((x1 - x0 + 1) * (y1 - y0 + 1) > 120) return; // trop de tuiles : on attend d'être plus près
  const cx = colonne(vue.lon, NIVEAU_DONNEES); // centre
  const cy = ligne(vue.lat, NIVEAU_DONNEES);
  const neuves: { x: number; y: number; d: number }[] = []; // tuiles pas encore demandées
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const k = `${x}/${y}`; // identifiant
    if (!tuilesLues.has(k)) neuves.push({ x, y, d: Math.hypot(x + 0.5 - cx, y + 0.5 - cy) }); // à demander
  }
  neuves.sort((p, q) => p.d - q.d); // les plus proches d'abord
  fileDonnees.length = 0; // la file ne garde que ce qui est utile à cette vue
  for (const n of neuves) fileDonnees.push({ x: n.x, y: n.y }); // à la file (marquées « lues » seulement quand leur téléchargement démarre)
  pomperDonnees(); // démarre
}

// Recalcule l'époque d'après la date du monde ; renvoie vrai si l'aspect du sol doit être refait.
function majEpoque(): boolean {
  const e = epoqueDe(instant ?? maintenant(), vue.lat); // époque de la date choisie (ou du moment)
  const change = e.styleCle !== epoque.styleCle; // le bâti, les cultures, les routes ou la saison ont changé ?
  epoque = e;
  if (change) { propsTuiles.clear(); tuilesLues.clear(); fileDonnees.length = 0; } // les objets sont à refaire
  return change;
}

// Charge le relief (tuiles d'altitude Terrarium) autour du centre : 3 × 3 tuiles, niveau adapté au zoom.
function majRelief(zMosaique: number): void {
  const z = Math.max(7, Math.min(13, zMosaique - 2)); // niveau du relief
  const garde = relief && relief.z === z && (() => { // le centre est-il encore dans la tuile centrale de la grille ?
    const cx = colonne(vue.lon, z); const cy = ligne(vue.lat, z);
    return cx >= relief!.x0 + 1 && cx < relief!.x0 + relief!.n - 1 && cy >= relief!.y0 + 1 && cy < relief!.y0 + relief!.n - 1;
  })();
  if (garde) return; // grille encore bonne
  const g = fenetreRelief(vue.lon, vue.lat, z, 3); // nouvelle grille
  relief = g; // adopte (les altitudes arrivent ensuite)
  versionRelief++;
  for (let j = 0; j < g.n; j++) for (let i = 0; i < g.n; i++) {
    const x = g.x0 + i; const y = g.y0 + j; // tuile
    const img = new Image(); // téléchargement
    img.crossOrigin = 'anonymous'; // pour lire les pixels
    img.onload = () => {
      if (relief !== g) return; // grille périmée
      const c = document.createElement('canvas'); // lecture
      c.width = 256; c.height = 256;
      const cx = c.getContext('2d', { willReadFrequently: true })!;
      cx.drawImage(img, 0, 0);
      try { poserTuileRelief(g, x, y, cx.getImageData(0, 0, 256, 256).data); } catch { return; } // lecture refusée : relief plat
      versionRelief++; // le maillage doit être refait
      demander();
    };
    img.src = SOURCE_RELIEF(z, x, y); // télécharge
  }
}

// Choisit les tuiles satellite de la zone visée (au repos, de près) et les charge.
function majTuiles(): void {
  if (!gl || repli) return; // pas de 3D, ou matière simple
  const u = gl.matiere.uniforms; // réglages du shader
  if (vue.zoom < 2.5) {
    u.uActif.value = 0; // globe entier : la photo suffit
    u.uActifVieux.value = 0; // plus d'ancienne mosaïque
    fenetreCourante = null;
    return;
  }
  const sol = !modeSolEchec && (canvas.clientWidth * 6371) / rayon() <= LARGEUR_HEXAS_KM; // assez près : sol redessiné (à toutes les dates : OpenStreetMap est adapté à l'époque)
  const change = sol !== modeSol; // changement de source ?
  modeSol = sol; // adopte
  const styleChange = majEpoque(); // date : bâti, cultures, routes, saison
  const z = Math.max(NIVEAU_MIN, niveauTuiles(rayon(), vue.lat, sourceActive().niveauMax) - (modeSol ? 1 : 0)); // niveau voulu (un cran de moins en vue inclinée : la mosaïque couvre plus large)
  if (modeSol) majRelief(z); // relief de la zone
  const cur = fenetreCourante; // fenêtre en place
  if (!change && !styleChange && cur && cur.z === z && gardeFenetre(cur)) return; // le centre est encore bien à l'intérieur : on ne change rien
  const f = fenetreTuiles(vue.lon, vue.lat, z); // nouvelle fenêtre
  if (cur && tuilesPosees > 0) {
    // L'ancienne mosaïque reste affichée sous la nouvelle, jusqu'à ce que celle-ci soit remplie.
    const ctx = ancienne.canvas.getContext('2d')!; // dessin de l'ancienne
    ctx.clearRect(0, 0, ancienne.canvas.width, ancienne.canvas.height);
    ctx.drawImage(mosaique.canvas, 0, 0); // copie la mosaïque en place
    ancienne.tex.needsUpdate = true;
    (u.uBornesVieux.value as THREE.Vector4).copy(u.uBornes.value as THREE.Vector4); // ses limites
    u.uActifVieux.value = 1; // on la garde
  }
  fenetreCourante = f; // adopte la fenêtre
  tuilesPosees = 0; // aucune tuile posée dans la nouvelle
  tuilesLoties.clear();
  eauPresente = false; // à recalculer avec les nouvelles tuiles
  const mq = masqueEau.canvas.getContext('2d')!; mq.fillStyle = '#000'; mq.fillRect(0, 0, masqueEau.canvas.width, masqueEau.canvas.height); // pas d'eau tant que les tuiles ne sont pas là
  masqueEau.tex.needsUpdate = true;
  tuilesEchec = 0; // aucun échec
  const mc = mosaique.canvas.getContext('2d')!; // mosaïque neuve
  mc.clearRect(0, 0, mosaique.canvas.width, mosaique.canvas.height);
  if (modeSol) { mc.fillStyle = '#a8a270'; mc.fillRect(0, 0, mosaique.canvas.width, mosaique.canvas.height); } // en attendant les tuiles : couleur de terre
  mosaique.tex.needsUpdate = true; // la carte graphique reprend la mosaïque
  (u.uBornes.value as THREE.Vector4).set(f.lonMin, f.lonMax, f.yMin, f.yMax); // limites pour le shader
  u.uActif.value = 1; // active
  const cx0 = colonne(vue.lon, f.z); const cy0 = ligne(vue.lat, f.z); // centre en tuiles
  const ordre = [...f.tuiles].sort((p, q) => Math.hypot(p.x + 0.5 - cx0, p.y + 0.5 - cy0) - Math.hypot(q.x + 0.5 - cx0, q.y + 0.5 - cy0)); // le centre d'abord
  for (const { x, y } of ordre) chargerTuile(f, x, y, 0);
}

// Demande une tuile de la fenêtre ; en cas d'échec, réessaie jusqu'à trois fois (après 1,5 s puis 4 s puis 9 s).
function chargerTuile(f: Fenetre, x: number, y: number, tentative: number): void {
  const cle = `${modeSol ? 'sol' : source}/${f.z}/${x}/${y}`; // identifiant de la tuile (source comprise)
  const connue = imagesTuiles.get(cle); // déjà demandée ?
  if (connue) {
    if (connue.complete && connue.naturalWidth > 0) poserTuile(connue, f.z, x, y); // déjà là : on la pose
    return; // sinon elle arrive
  }
  const img = new Image(); // nouvelle tuile
  img.crossOrigin = 'anonymous'; // le shader a besoin de lire les pixels
  img.onload = () => { poserTuile(img, f.z, x, y); demander(); }; // arrivée : pose et redessine
  img.onerror = () => {
    imagesTuiles.delete(cle); // on pourra la redemander
    echecTuile(f); // on le note (bascule de source si tout échoue)
    if (tentative < 3) window.setTimeout(() => { if (fenetreCourante === f) chargerTuile(f, x, y, tentative + 1); }, [1500, 4000, 9000][tentative]); // nouvel essai
  };
  imagesTuiles.set(cle, img); // note la demande
  if (imagesTuiles.size > 200) imagesTuiles.delete(imagesTuiles.keys().next().value as string); // garde au plus 200 tuiles en mémoire
  img.src = sourceActive().url(f.z, x, y); // télécharge
}

// Lit le pixel du centre juste après le rendu : s'il est noir, la 3D ne donne rien et on se replie sur la photo simple.
function verifierRendu(w: number, h: number): void {
  if (!gl || enGeste || w === 0 || h === 0) return; // seulement au repos, et si la zone est visible
  const ctx = gl.rend.getContext(); // contexte WebGL
  const dpr = gl.rend.getPixelRatio(); // rapport de pixels
  const px = new Uint8Array(4); // pixel lu
  ctx.readPixels(Math.floor((w / 2) * dpr), Math.floor((h / 2) * dpr), 1, 1, ctx.RGBA, ctx.UNSIGNED_BYTE, px); // centre de l'écran
  const ext = ctx.getExtension('WEBGL_debug_renderer_info'); // nom de la carte graphique
  const carte = ext ? String(ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL)).slice(0, 40) : 'carte inconnue'; // nom court
  byId('globe-diag').textContent = ` · 3D ${repli ? 'simple' : 'shader'} pixel ${px[0]},${px[1]},${px[2]},${px[3]} · tuiles ${tuilesPosees}/${fenetreCourante?.tuiles.length ?? 0}${tuilesEchec ? ` (échecs ${tuilesEchec})` : ''} · ${carte}`; // diagnostic
  const vide = px[0] + px[1] + px[2] === 0 || px[3] === 0; // noir ou transparent
  if (vide && !repli) replier('rendu 3D vide (pixel du centre noir)'); // la 3D complète ne donne rien : photo simple
}

// Place les objets 3D (arbres, maisons…) des tuiles lues sur le relief, quand les cases sont assez grandes pour qu'on les distingue.
function majObjets(w: number, _h: number, R: number): void {
  if (!gl || !vueInc) return;
  const { groupe, meshes } = gl.objets; // objets 3D
  const rayonHexa = (R * 0.5774) / 6371; // rayon d'une case en pixels
  if (rayonHexa < 12 || propsTuiles.size === 0) { groupe.visible = false; return; } // trop loin : rien
  const largeurM = (w * 6371000) / R; // largeur de l'écran en mètres
  const portee = largeurM * 1.6; // distance maximale du centre
  const centre = vueInc.local(vue.lon, vue.lat); // centre de la vue
  const echelle = 0.13 * 577; // hauteur d'un arbre en mètres (accentuée pour qu'on la voie)
  const compte = meshes.map(() => 0); // objets posés par sorte
  const m = new THREE.Matrix4(); // matrice d'un objet
  const q = new THREE.Quaternion(); // rotation
  const axe = new THREE.Vector3(0, 0, 1); // axe vertical
  const pos = new THREE.Vector3(); // position
  const sc = new THREE.Vector3(); // taille
  const teinte = new THREE.Color(); // couleur de saison d'un objet
  const arbre = OBJETS.indexOf('arbre'); const feuillu = OBJETS.indexOf('feuillu'); const palmier = OBJETS.indexOf('palmier'); const arbreNeige = OBJETS.indexOf('arbreNeige'); const feuilluNu = OBJETS.indexOf('feuilluNu'); // sortes d'arbres
  for (const liste of propsTuiles.values()) {
    for (const p of liste) {
      let k = p.objet; // sorte d'objet
      let taille = p.taille; // facteur de taille
      const u = p.angle / (2 * Math.PI); // nombre stable entre 0 et 1 propre à l'objet
      if (k === arbre) {
        // L'espèce d'arbre dépend du climat : conifères au nord, feuillus au milieu, pins et oliviers au sud, palmiers sous les tropiques.
        switch (epoque.biome) {
          case 'polaire': if (u > 0.1) continue; break; // presque pas d'arbres
          case 'taiga': break; // conifères
          case 'tempere': k = u < 0.55 ? feuillu : arbre; break;
          case 'mediterraneen': k = u < 0.7 ? feuillu : arbre; taille *= 0.8; break;
          case 'subtropical': k = u < 0.4 ? palmier : feuillu; break;
          case 'tropical': k = u < 0.55 ? palmier : feuillu; taille *= 1.15; break;
        }
      }
      // Saison et neige : feuillus nus l'hiver, conifères enneigés au-dessus de la limite des neiges.
      const enneige = (k === arbre || k === feuillu) && vueInc.altitudeAbs(p.lon, p.lat) > epoque.neigeAlt - 60; // arbre sous la neige ?
      if (k === arbre && enneige) k = arbreNeige;
      else if (k === feuillu && (epoque.feuillage < 0.25 || enneige)) k = feuilluNu;
      if (compte[k] >= 6000) continue; // plafond d'instances atteint
      const l = vueInc.local(p.lon, p.lat); // position locale
      if (Math.abs(l.x - centre.x) > portee || Math.abs(l.y - centre.y) > portee * 1.6) continue; // trop loin
      q.setFromAxisAngle(axe, p.angle); // tourne l'objet
      pos.set(l.x, l.y, vueInc.hauteur(p.lon, p.lat)); // posé sur le relief
      const s = echelle * taille; // taille de cet objet
      sc.set(s, s, s);
      m.compose(pos, q, sc);
      // Couleur de saison : feuillus roux à l'automne.
      teinte.setRGB(1, 1, 1);
      if (k === feuillu) {
        const hiver = 1 - epoque.feuillage; // 0 en été, 1 en hiver
        teinte.lerp(new THREE.Color(0.62, 0.5, 0.38), hiver * 0.85).lerp(new THREE.Color(1.5, 0.85, 0.3), epoque.automne * 0.7 * (1 - hiver));
      }
      meshes[k].setMatrixAt(compte[k], m); // pose l'instance
      meshes[k].setColorAt(compte[k], teinte);
      compte[k]++;
    }
  }
  meshes.forEach((mesh, k) => { mesh.count = compte[k]; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }); // met à jour
  groupe.visible = compte.some((c) => c > 0); // montré s'il y a quelque chose
}

// Dessine la vue 3D (même cadrage que le dessin 2D).
function dessinerGL(): void {
  if (!gl || repli) return;
  const w = canvas.clientWidth; // largeur
  const h = canvas.clientHeight; // hauteur
  if (w === 0 || h === 0) return; // zone cachée : rien à dessiner
  const R = rayon(); // rayon à l'écran
  gl.rend.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); // netteté
  gl.rend.setSize(w, h, false); // taille
  // Vue inclinée du sol (de près, quand la mosaïque du sol est là).
  inclineeActive = false;
  if (modeSol && vueInc && fenetreCourante && gl.matiere.uniforms.uActif.value === 1) {
    const b = gl.matiere.uniforms.uBornes.value as THREE.Vector4; // limites de la mosaïque
    vueInc.placer(vue.lon, vue.lat, (w * 6371000) / R, w, h, relief, versionRelief, { lonMin: b.x, lonMax: b.y, yMin: b.z, yMax: b.w }); // maillage et caméra
    vueInc.eclairer(epoque.elevation, epoque.azimut); // soleil selon l'heure et la saison
    vueInc.uTemps.value = performance.now() / 1000; // temps des vagues
    vueInc.uNeige.value = epoque.neigeAlt; // limite des neiges selon la saison et le climat
    majObjets(w, h, R); // arbres, maisons… posés sur le relief
    gl.rend.render(vueInc.scene, vueInc.camera); // dessine
    inclineeActive = true;
    return;
  }
  gl.objets.groupe.visible = false; // objets seulement en vue inclinée
  gl.cam.left = -w / 2; gl.cam.right = w / 2; gl.cam.top = h / 2; gl.cam.bottom = -h / 2; // cadre en pixels
  gl.cam.updateProjectionMatrix();
  const dpr = gl.rend.getPixelRatio(); // pixels de l'écran par pixel CSS
  const rho = rhoMax(R, (Math.hypot(w, h) / 2) * 1.02); // angle visible dans l'écran
  const m = construireMaillage(vue.lon, vue.lat, R, rho); // grille déjà projetée en pixels
  const g = gl.maille.geometry; // géométrie du globe
  g.setAttribute('position', new THREE.BufferAttribute(m.positions, 3)); // positions à l'écran
  g.setAttribute('dir', new THREE.BufferAttribute(m.directions, 3)); // directions sur le globe
  if (!g.getIndex()) g.setIndex(new THREE.BufferAttribute(m.indices, 1)); // triangles (toujours les mêmes)
  gl.matiere.uniforms.uLod.value = Math.max(0, Math.log2(2048 / (2 * Math.PI * R * dpr))); // détail de la photo adapté à la taille à l'écran
  const pt = position ? pointEcran(position.lon, position.lat, vue.lon, vue.lat, R) : null; // point bleu à l'écran
  gl.points.visible = pt !== null; // caché s'il est derrière le globe
  if (pt) gl.points.position.set(pt.x, pt.y, 1); // place le point
  gl.rend.render(gl.scene, gl.cam); // dessine
  verifierRendu(w, h); // contrôle que quelque chose est bien dessiné
}

// Signale un geste en cours : dessin léger, puis dessin net 150 ms après le dernier mouvement.
function geste(): void {
  enGeste = true; // dessin léger
  if (coucheAttente) coucheAttente.style.display = 'none'; // les flèches reviendront au repos
  window.clearTimeout(minuteurRepos); // repousse le retour au net
  minuteurRepos = window.setTimeout(() => {
    enGeste = false; // retour au détail
    garderVue(); // la vue est stable : on la garde
    dernierCalcul = 0; // force le calcul du pays
    demander(); // dessin net
  }, 150);
}

// Demande un dessin au prochain rafraîchissement (au plus un par image).
function demander(): void {
  if (enGeste && gl && !repli) {
    if (dessinPrevu) return; // déjà prévu
    dessinPrevu = true; // marque
    requestAnimationFrame(() => {
      dessinPrevu = false; // traité
      dessinerGL(); // 3D rapide
      canvas.style.visibility = 'hidden'; // montre la 3D
      glCanvas.style.visibility = 'visible';
    });
    return;
  }
  chercherPaysCentre(); // met à jour le pays central
  if (dessinPrevu) return; // déjà prévu
  dessinPrevu = true; // marque
  requestAnimationFrame(() => {
    majTuiles(); // tuiles satellite de la zone visée
    dessinerGL(); // photo 3D dessous
    dessiner(); // frontières nettes 2D dessus
    canvas.style.visibility = 'visible'; // montre le net
    glCanvas.style.visibility = repli ? 'hidden' : 'visible'; // la 3D, sauf si elle ne marche pas
  });
}

// Garde la vue (position et zoom) sur l'appareil, pour la retrouver au prochain lancement.
function garderVue(): void {
  try {
    localStorage.setItem('globe.vue', JSON.stringify(vue)); // écrit
  } catch {
    /* stockage plein ou interdit : on ne garde rien */
  }
}

// Demande la position réelle de l'utilisateur ; la recentre si demandé.
function localiser(recentrer: boolean): void {
  if (!navigator.geolocation) {
    info.textContent = 'Position indisponible sur cet appareil.'; // pas de GPS
    return;
  }
  navigator.geolocation.getCurrentPosition(
    (p) => {
      position = { lon: p.coords.longitude, lat: p.coords.latitude }; // mémorise (en mémoire seulement)
      if (recentrer) {
        vue = centrerSur(vue, position.lon, position.lat); // amène le globe sur toi
        garderVue(); // et le garde
      }
      info.textContent = 'Le point bleu est ta position réelle.'; // explication
      demander(); // redessine
    },
    () => {
      info.textContent = 'Position refusée ou introuvable : le point bleu n’est pas affiché.'; // refus
    },
    { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
  );
}

// Lit la date choisie (gardée sur l'appareil) ; null = heure du moment.
function readDate(): Instant | null {
  try {
    const brut = localStorage.getItem('globe.date'); // valeur gardée
    return brut ? corriger(JSON.parse(brut) as Instant) : null; // valide ou rien
  } catch {
    return null; // illisible : heure du moment
  }
}

// La date effectivement utilisée.
function dateEffective(): Instant {
  return instant ?? maintenant(); // choisie, sinon maintenant
}

// Texte du menu et de la barre selon la date.
function majTextes(): void {
  const txt = enTexte(dateEffective()); // date en français
  byId('globe-date-texte').textContent = instant ? `Date : ${txt}` : `Maintenant : ${txt}`; // barre de la carte
  byId('mi-date').textContent = `Date du monde : ${instant ? txt : 'maintenant'}`; // menu
  byId('globe-maintenant').hidden = instant === null; // le bouton ne sert que si on a changé la date
}

// Charge la carte qui correspond à la date (frontières actuelles ou historiques) et la montre.
async function appliquerDate(): Promise<void> {
  majTextes(); // textes à jour
  if (!actuel) return; // le globe n'est pas encore chargé : charger() rappellera
  const moi = ++jeton; // cette demande
  const annee = dateEffective().annee; // année demandée
  try {
    if (annee > 2012) {
      carteHistorique = false; // frontières actuelles : les villes ont un sens
      pays = actuel.pays; frontieres = actuel.front; paysLeger = actuel.leger; frontieresLeger = actuel.frontLeger; // frontières actuelles
      info.textContent = comparer(dateEffective(), maintenant()) > 0 ? 'Futur : on ne peut pas prédire les frontières, ce sont les actuelles.' : 'Frontières actuelles.'; // explication
    } else {
      if (!anneesHisto) anneesHisto = (await (await fetch(`${import.meta.env.BASE_URL}histoire/index.json`)).json()) as number[]; // liste des cartes
      const choix = choisirCarte(anneesHisto, annee); // la carte à montrer
      if (choix.type === 'historique') {
        let h = histoire.get(choix.annee); // déjà chargée ?
        if (!h) {
          info.textContent = 'Chargement de la carte historique…'; // attente
          const topo = (await (await fetch(`${import.meta.env.BASE_URL}histoire/monde_${choix.annee}.json`)).json()) as Topology; // fichier
          const obj = topo.objects.pays; // objet des pays
          h = { pays: (feature(topo, obj) as unknown as FeatureCollection).features as Pays[], front: mesh(topo, obj as never, (a, b) => a !== b) as MultiLineString }; // pays et frontières
          histoire.set(choix.annee, h); // garde
        }
        if (moi !== jeton) return; // une demande plus récente a pris le relais
        carteHistorique = true; // carte historique : on cache les villes modernes
        pays = h.pays; frontieres = h.front; paysLeger = h.pays; frontieresLeger = h.front; // carte historique
        const av = choix.annee < 0 ? `${-choix.annee} av. J.-C.` : String(choix.annee); // année de la carte
        info.textContent = `Frontières vers ${av} (la carte la plus proche avant la date).`; // explication
      }
    }
  } catch {
    info.textContent = 'Carte historique indisponible (réseau) : frontières actuelles.'; // échec réseau
    pays = actuel.pays; frontieres = actuel.front; paysLeger = actuel.leger; frontieresLeger = actuel.frontLeger; // repli
  }
  dernierCalcul = 0; // recalcule le pays central
  paysCentre = null;
  demander(); // redessine
}

// Charge les localités d'un carré de 5° (fichier de quelques dizaines de Ko), une seule fois.
async function chargerCarre(cle: string): Promise<void> {
  localites.set(cle, []); // marque « en cours » (liste vide en attendant)
  try {
    const brut = (await (await fetch(`${import.meta.env.BASE_URL}localites/${cle}.json`)).json()) as [number, number, string, number, number][]; // lon, lat, nom, habitants, capitale
    localites.set(cle, brut.map((v) => [v[0], v[1], v[2], v[3] / 1000, v[4]] as Ville)); // population en milliers
  } catch {
    /* carré vide ou réseau absent : il reste vide */
  }
  demander(); // redessine avec les localités
}

// Charge la liste des grandes villes (petit fichier, une seule fois) quand le zoom le demande.
async function chargerVilles(): Promise<void> {
  villesDemandees = true; // évite un double chargement
  try {
    villes = (await (await fetch(`${import.meta.env.BASE_URL}villes/villes.json`)).json()) as Ville[]; // liste triée par population
  } catch {
    villesDemandees = false; // on pourra réessayer
  }
  demander(); // redessine avec les villes
}

// Charge les pays actuels (fichier séparé, chargé à la première ouverture de l'écran).
async function charger(): Promise<void> {
  if (actuel || paysLeger.length > 0) return; // déjà fait
  info.textContent = 'Chargement du globe…'; // attente
  const leger = (await import('world-atlas/countries-110m.json')).default as unknown as Topology; // version simplifiée
  paysLeger = (feature(leger, leger.objects.countries) as unknown as FeatureCollection).features as Pays[]; // pays simples
  frontieresLeger = mesh(leger, leger.objects.countries as never, (a, b) => a !== b) as MultiLineString; // frontières simples
  pays = paysLeger; // en attendant le détail
  frontieres = frontieresLeger;
  demander(); // premier dessin
  const donnees = (await import('world-atlas/countries-50m.json')).default as unknown as Topology; // fichier des pays
  const collection = feature(donnees, donnees.objects.countries) as unknown as FeatureCollection; // pays
  actuel = { leger: paysLeger, frontLeger: frontieresLeger, pays: collection.features as Pays[], front: mesh(donnees, donnees.objects.countries as never, (a, b) => a !== b) as MultiLineString }; // frontières actuelles
  info.textContent = 'Tourne le globe au doigt ou à la souris ; pince ou molette pour zoomer.'; // aide courte
  await appliquerDate(); // montre la carte de la date choisie
}

let saisie: Instant = maintenant(); // date en cours de choix dans le calendrier (pas encore appliquée)

// Dessine la grille des jours du mois affiché.
function dessinerJours(): void {
  const zone = byId('cal-jours'); // grille
  zone.replaceChildren(); // vide
  const aujourdhui = maintenant(); // pour repérer aujourd'hui
  for (const semaine of grilleMois(saisie.annee, saisie.mois)) {
    for (const j of semaine) {
      if (j === null) {
        const vide = document.createElement('span'); // case vide
        vide.className = 'cal-vide';
        zone.append(vide);
        continue;
      }
      const b = document.createElement('button'); // un jour
      b.type = 'button';
      b.textContent = String(j); // texte sûr
      b.className = 'cal-jour';
      if (j === saisie.jour) b.classList.add('cal-choisi'); // jour choisi
      if (aujourdhui.annee === saisie.annee && aujourdhui.mois === saisie.mois && aujourdhui.jour === j) b.classList.add('cal-aujourdhui'); // aujourd'hui
      b.addEventListener('click', () => { saisie = { ...saisie, jour: j }; majCalendrier(); }); // choisit le jour
      zone.append(b);
    }
  }
}

// Remet le calendrier en accord avec la saisie.
function majCalendrier(): void {
  (byId('date-annee') as HTMLInputElement).value = String(saisie.annee); // année
  (byId('date-mois') as HTMLSelectElement).value = String(saisie.mois); // mois
  (byId('date-heure') as HTMLInputElement).value = `${String(saisie.heure).padStart(2, '0')}:${String(saisie.minute).padStart(2, '0')}`; // heure
  dessinerJours(); // grille
  byId('date-resume').textContent = enTexte(saisie); // récapitulatif
}

// Lit l'année, le mois et l'heure saisis à la main.
function lireChamps(): void {
  const [h, m] = ((byId('date-heure') as HTMLInputElement).value || '00:00').split(':').map(Number); // heure et minute
  saisie = corriger({ annee: Number((byId('date-annee') as HTMLInputElement).value), mois: Number((byId('date-mois') as HTMLSelectElement).value), jour: saisie.jour, heure: h, minute: m }); // valeurs valides
  majCalendrier(); // redessine
}

// Enregistre la date (null = heure du moment) et met la carte à jour.
function choisirDate(i: Instant | null): void {
  instant = i; // nouvelle date
  try {
    if (i) localStorage.setItem('globe.date', JSON.stringify(i)); // garde sur l'appareil
    else localStorage.removeItem('globe.date'); // retour à maintenant
  } catch {
    /* stockage plein ou interdit : la date reste en mémoire */
  }
  void appliquerDate(); // carte et textes
}

// Branche la fenêtre de date, le menu et les boutons.
function brancherDate(): void {
  const mois = byId('date-mois') as HTMLSelectElement; // liste des mois
  ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'].forEach((nom, k) => {
    const o = document.createElement('option'); // un mois
    o.value = String(k + 1);
    o.textContent = nom; // texte sûr
    mois.append(o);
  });
  const ouvrir = () => { saisie = dateEffective(); majCalendrier(); openDialog('dialog-date'); }; // ouvre sur la date en cours
  byId('mi-date').addEventListener('click', ouvrir); // menu ⚙
  byId('globe-date').addEventListener('click', ouvrir); // bouton de la carte
  byId('cal-prec').addEventListener('click', () => { saisie = decalerMois(saisie, -1); majCalendrier(); }); // mois précédent
  byId('cal-suiv').addEventListener('click', () => { saisie = decalerMois(saisie, 1); majCalendrier(); }); // mois suivant
  for (const id of ['date-annee', 'date-mois', 'date-heure']) byId(id).addEventListener('change', lireChamps); // saisie à la main
  byId('date-appliquer').addEventListener('click', () => { choisirDate(saisie); closeTopDialog(); }); // applique
  byId('date-maintenant').addEventListener('click', () => { choisirDate(null); closeTopDialog(); }); // bouton Maintenant du calendrier
  byId('globe-maintenant').addEventListener('click', () => choisirDate(null)); // bouton rapide
  majTextes(); // textes de départ
}

// Pose un point de mesure là où l'on a touché (coordonnées de l'écran).
function poserPointMesure(cx: number, cy: number): void {
  const r = canvas.getBoundingClientRect(); // position du canevas
  const ll = projection().invert?.([cx - r.left, cy - r.top]); // longitude, latitude touchées
  if (!ll || !isFinite(ll[0]) || !isFinite(ll[1])) return; // en dehors du globe
  mesurePoints.push({ lon: ll[0], lat: ll[1] }); // nouveau point
  majMesure(); // textes et boutons
  demander(); // redessine
}

// Met à jour le bouton Mesure, le bouton Effacer et le message.
function majMesure(): void {
  byId('globe-mesure').classList.toggle('actif', mesureActive); // bouton enfoncé
  byId('globe-mesure').textContent = mesureActive ? 'Fin mesure' : 'Mesure'; // texte du bouton
  byId('globe-mesure-effacer').hidden = mesurePoints.length === 0; // visible s'il y a des points
  if (mesureActive) info.textContent = mesurePoints.length === 0 ? 'Mesure : touche la carte pour poser le premier point.' : `Mesure : ${mesurePoints.length} point(s), total ${texteDistance(longueurKm(mesurePoints))}. Touche pour en ajouter.`; // consigne
  else majTextes(); // retour au texte habituel
}

// Branche les gestes : un pointeur tourne, deux pointeurs zooment, la molette zoome.
function brancherGestes(): void {
  const zone = canvas.parentElement!; // les gestes sont reçus par la zone (les deux calques s'effacent à tour de rôle)
  const pointeurs = new Map<number, { x: number; y: number }>(); // pointeurs actifs
  let ecart = 0; // distance entre deux doigts
  let departTap: { x: number; y: number; t: number; seul: boolean } | null = null; // début d'un éventuel toucher simple
  zone.addEventListener('pointerdown', (e) => {
    departTap = { x: e.clientX, y: e.clientY, t: Date.now(), seul: pointeurs.size === 0 }; // un seul doigt au départ ?
    zone.setPointerCapture(e.pointerId); // suit le doigt hors du canevas
    pointeurs.set(e.pointerId, { x: e.clientX, y: e.clientY }); // note le pointeur
    if (pointeurs.size === 2) {
      const [a, b] = [...pointeurs.values()]; // les deux doigts
      ecart = Math.hypot(a.x - b.x, a.y - b.y); // distance de départ
    }
  });
  zone.addEventListener('pointermove', (e) => {
    const avant = pointeurs.get(e.pointerId); // ancienne position
    if (!avant) return; // pas de geste
    const apres = { x: e.clientX, y: e.clientY }; // nouvelle position
    pointeurs.set(e.pointerId, apres); // met à jour
    if (pointeurs.size === 1) {
      geste(); // dessin léger
      vue = tourner(vue, apres.x - avant.x, (apres.y - avant.y) * (inclineeActive ? 1.4 : 1), rayon()); // tourne (en vue inclinée, un pixel vertical vaut plus de terrain)
    } else if (pointeurs.size === 2) {
      const [a, b] = [...pointeurs.values()]; // les deux doigts
      const d = Math.hypot(a.x - b.x, a.y - b.y); // nouvelle distance
      geste(); // dessin léger
      if (ecart > 0) vue = zoomer(vue, d / ecart, zoomMax()); // pince
      ecart = d; // mémorise
    }
    demander(); // redessine
  });
  const fin = (e: PointerEvent) => {
    if (e.type === 'pointerup' && mesureActive && departTap && departTap.seul && pointeurs.size === 1 && Math.hypot(e.clientX - departTap.x, e.clientY - departTap.y) < 8 && Date.now() - departTap.t < 600) poserPointMesure(e.clientX, e.clientY); // toucher bref : un point de mesure
    if (pointeurs.size > 1) departTap = null; // pince : pas un toucher
    pointeurs.delete(e.pointerId); // retire le pointeur
    ecart = 0; // plus de pince
    dernierCalcul = 0; // force le calcul du pays
    demander(); // redessine
  };
  zone.addEventListener('pointerup', fin);
  zone.addEventListener('pointercancel', fin);
  zone.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault(); // la page ne défile pas
      geste(); // dessin léger
      vue = zoomer(vue, Math.exp(-e.deltaY * 0.0015), zoomMax()); // zoom progressif
      demander(); // redessine
    },
    { passive: false },
  );
}

// Anime l'eau (vagues, reflets) : seulement quand de l'eau est visible en vue inclinée, au repos, à environ 30 images par seconde.
let dernierEau = 0; // date du dernier dessin de l'eau
function boucleEau(t: number): void {
  requestAnimationFrame(boucleEau); // image suivante
  if (!gl || !vueInc || !inclineeActive || !eauPresente || enGeste || document.visibilityState !== 'visible') return; // rien à animer
  if (t - dernierEau < 33) return; // pas plus de 30 images par seconde
  dernierEau = t;
  vueInc.uTemps.value = t / 1000; // le temps des vagues
  gl.rend.render(vueInc.scene, vueInc.camera); // redessine seulement la 3D (la vue n'a pas changé)
}

// Initialise l'écran Carte (globe).
export function initGlobe(): void {
  canvas = byId('globe-canvas') as HTMLCanvasElement; // zone de dessin
  glCanvas = byId('globe-gl') as HTMLCanvasElement; // zone 3D
  creerGL(); // scène 3D
  requestAnimationFrame(boucleEau); // animation de l'eau
  info = byId('globe-info'); // ligne d'information
  brancherGestes(); // gestes
  brancherDate(); // date du monde
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') garderVue(); }); // app quittée : on garde la vue
  window.addEventListener('pagehide', garderVue); // idem à la fermeture
  byId('globe-position').addEventListener('click', () => localiser(true)); // bouton « Ma position »
  byId('globe-mesure').addEventListener('click', () => {
    mesureActive = !mesureActive; // active ou coupe l'outil
    if (!mesureActive) mesurePoints = []; // en quittant, on efface
    majMesure(); // met à jour l'affichage
    demander(); // redessine
  });
  byId('globe-mesure-effacer').addEventListener('click', () => {
    mesurePoints = []; // efface les points
    majMesure(); // met à jour l'affichage
    demander(); // redessine
  });
  byId('globe-monde').addEventListener('click', () => {
    vue = { ...vue, zoom: 1 }; // globe entier
    garderVue(); // le garde
    demander(); // redessine
  });
  new ResizeObserver(demander).observe(canvas); // redessine si la taille change
  onScreenShown('carte', () => {
    majTextes(); // l'heure du moment avance : on rafraîchit le texte
    void charger(); // charge les pays au premier affichage
    if (!position) localiser(vueGardee === null); // va chercher la position ; ne recentre que si aucune vue n'était gardée
    demander(); // dessine
  });
}
