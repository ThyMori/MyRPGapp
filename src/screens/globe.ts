// Écran « Carte » de GodHorizon : un globe terrestre qu'on tourne au doigt ou à la souris.
// Fond : Natural Earth via world-atlas (domaine public). Zoom maximal : un pays, avec son nom et sa frontière.
import { geoContains, geoEquirectangular, geoGraticule10, geoOrthographic, geoPath } from 'd3-geo'; // projection et tracé
import type { GeoPermissibleObjects } from 'd3-geo'; // type des objets à tracer
import type { Feature, FeatureCollection, MultiLineString } from 'geojson'; // formes géographiques
import * as THREE from 'three'; // 3D (rotation fluide sur la carte graphique)
import { feature, mesh } from 'topojson-client'; // conversion du fichier de pays
import type { Topology } from 'topojson-specification'; // type du fichier
import { numericToAlpha2 } from 'i18n-iso-countries'; // code ONU → code à 2 lettres
import { byId } from '../ui/dom'; // éléments
import { onScreenShown } from '../ui/nav'; // navigation
import { centrerSur, nommerPays, tourner, zoomer, type VueGlobe } from '../globe/vue'; // logique pure

type Pays = Feature & { id?: string | number }; // un pays : forme + code numérique ONU

let vue: VueGlobe = { lon: 10, lat: 30, zoom: 1 }; // vue courante
let pays: Pays[] = []; // pays détaillés (50 m), au repos
let frontieres: MultiLineString | null = null; // frontières détaillées
let paysLeger: Pays[] = []; // pays simplifiés (110 m), pendant le geste
let frontieresLeger: MultiLineString | null = null; // frontières simplifiées
let enGeste = false; // un geste est-il en cours ? (dessin léger)
let minuteurRepos: number | undefined; // minuteur du dessin net
let position: { lon: number; lat: number } | null = null; // position réelle de l'utilisateur
let paysCentre: Pays | null = null; // pays au centre de l'écran
let dernierCalcul = 0; // date du dernier calcul du pays central
let dessinPrevu = false; // un dessin est-il déjà demandé ?
let canvas: HTMLCanvasElement; // zone de dessin nette (2D), visible au repos
let glCanvas: HTMLCanvasElement; // zone 3D, visible pendant le geste
let gl: { rend: THREE.WebGLRenderer; scene: THREE.Scene; cam: THREE.OrthographicCamera; haut: THREE.Group; sphere: THREE.Mesh; point: THREE.Mesh; matiere: THREE.MeshBasicMaterial } | null = null; // scène 3D (null = indisponible)
let info: HTMLElement; // ligne d'information
const noms = new Intl.DisplayNames(['fr'], { type: 'region' }); // noms de pays en français

// Lit une variable CSS (couleur du thème) avec une valeur de secours.
function couleur(nom: string, secours: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(nom).trim() || secours; // thème actuel
}

// Rayon du globe à l'écran (pixels), zoom compris.
function rayon(): number {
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

// Nom français d'un pays à partir de son code ONU, sinon le nom du fichier (anglais).
function nomDe(p: Pays): string {
  const anglais = String(p.properties?.name ?? '?'); // nom de secours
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
  paysCentre = nommerPays(vue.zoom) ? (pays.find((p) => geoContains(p, [vue.lon, vue.lat])) ?? null) : null; // pays ou rien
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
  const proj = projection(); // projection
  const chemin = geoPath(proj, g); // tracé sur le canevas
  const texte = couleur('--text', '#e8e8e8'); // couleur du texte
  // Océan.
  g.beginPath();
  chemin({ type: 'Sphere' });
  g.fillStyle = '#12202b';
  g.fill();
  // Quadrillage (seulement au repos).
  if (!enGeste) {
    g.beginPath();
    chemin(geoGraticule10());
    g.strokeStyle = 'rgba(255,255,255,0.07)';
    g.lineWidth = 0.6;
    g.stroke();
  }
  const terres = enGeste && paysLeger.length ? paysLeger : pays; // détail selon le geste
  const bords = enGeste && paysLeger.length ? frontieresLeger : frontieres; // idem
  // Terres.
  g.beginPath();
  for (const p of terres) chemin(p as GeoPermissibleObjects);
  g.fillStyle = '#4b5a46';
  g.fill();
  // Frontières.
  if (bords) {
    g.beginPath();
    chemin(bords);
    g.strokeStyle = 'rgba(235,235,225,0.55)';
    g.lineWidth = 0.8;
    g.stroke();
  }
  // Pays au centre : frontière mise en valeur.
  if (paysCentre) {
    g.beginPath();
    chemin(paysCentre as GeoPermissibleObjects);
    g.fillStyle = 'rgba(255,255,255,0.10)';
    g.fill();
    g.strokeStyle = '#f2e6b8';
    g.lineWidth = 2;
    g.stroke();
  }
  // Contour du globe.
  g.beginPath();
  chemin({ type: 'Sphere' });
  g.strokeStyle = 'rgba(255,255,255,0.25)';
  g.lineWidth = 1;
  g.stroke();
  // Point bleu : position réelle (seulement sur la face visible).
  if (position) {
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
  // Nom du pays en haut.
  if (paysCentre) {
    g.font = '600 20px system-ui, sans-serif';
    g.textAlign = 'center';
    g.lineWidth = 4;
    g.strokeStyle = 'rgba(0,0,0,0.7)';
    g.strokeText(nomDe(paysCentre), w / 2, 34);
    g.fillStyle = texte;
    g.fillText(nomDe(paysCentre), w / 2, 34);
  }
}

// Distance angulaire (degrés) entre un point et le centre de la vue.
function angleDuCentre(p: { lon: number; lat: number }): number {
  const r = Math.PI / 180; // degrés → radians
  const c = Math.sin(vue.lat * r) * Math.sin(p.lat * r) + Math.cos(vue.lat * r) * Math.cos(p.lat * r) * Math.cos((p.lon - vue.lon) * r); // cosinus de l'angle
  return Math.acos(Math.min(1, Math.max(-1, c))) / r; // angle en degrés
}

// Dessine le monde à plat (projection équirectangulaire) pour en faire la texture de la sphère 3D.
function faireTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); // toile hors écran
  c.width = 4096; // 360° en 4096 pixels
  c.height = 2048; // 180° en 2048 pixels
  const g = c.getContext('2d')!; // contexte 2D
  const chemin = geoPath(geoEquirectangular().fitSize([c.width, c.height], { type: 'Sphere' }), g); // tracé plat
  g.fillStyle = '#12202b'; // océan
  g.fillRect(0, 0, c.width, c.height);
  g.beginPath();
  for (const p of pays) chemin(p as GeoPermissibleObjects); // terres
  g.fillStyle = '#4b5a46';
  g.fill();
  if (frontieres) {
    g.beginPath();
    chemin(frontieres); // frontières
    g.strokeStyle = 'rgba(235,235,225,0.55)';
    g.lineWidth = 1.6;
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c); // texture
  t.colorSpace = THREE.SRGBColorSpace; // couleurs correctes
  t.anisotropy = 4; // moins de flou en biais
  return t;
}

// Prépare la scène 3D (sphère texturée vue de face, caméra orthographique comme la projection 2D).
function creerGL(): void {
  try {
    const rend = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, alpha: true }); // moteur
    const scene = new THREE.Scene(); // scène
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20000); // caméra sans perspective
    cam.position.z = 10000; // recule
    const matiere = new THREE.MeshBasicMaterial({ color: 0x12202b }); // sans lumière
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), matiere); // globe de rayon 1
    const haut = new THREE.Group(); // groupe qui incline le globe (latitude)
    haut.add(sphere);
    const point = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: 0x4285f4 })); // point bleu
    point.visible = false; // caché tant qu'on ne connaît pas la position
    sphere.add(point);
    scene.add(haut);
    gl = { rend, scene, cam, haut, sphere, point, matiere };
  } catch {
    gl = null; // pas de WebGL : on garde le dessin 2D léger
  }
}

// Met la texture à jour quand les pays détaillés sont chargés.
function majTexture(): void {
  if (!gl) return; // pas de 3D
  const ancienne = gl.matiere.map; // ancienne texture
  gl.matiere.map = faireTexture(); // nouvelle
  gl.matiere.color.set(0xffffff); // couleurs vraies
  gl.matiere.needsUpdate = true;
  ancienne?.dispose(); // libère
}

// Dessine la vue 3D (même cadrage que le dessin 2D).
function dessinerGL(): void {
  if (!gl) return;
  const w = canvas.clientWidth; // largeur
  const h = canvas.clientHeight; // hauteur
  const R = rayon(); // rayon à l'écran
  gl.rend.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); // netteté
  gl.rend.setSize(w, h, false); // taille
  gl.cam.left = -w / 2; gl.cam.right = w / 2; gl.cam.top = h / 2; gl.cam.bottom = -h / 2; // cadre en pixels
  gl.cam.updateProjectionMatrix();
  gl.haut.scale.setScalar(R); // taille du globe
  gl.haut.rotation.x = (vue.lat * Math.PI) / 180; // latitude vers le centre
  gl.sphere.rotation.y = -Math.PI / 2 - (vue.lon * Math.PI) / 180; // longitude vers le centre
  if (position) {
    const la = (position.lat * Math.PI) / 180; // latitude en radians
    const lo = (position.lon * Math.PI) / 180; // longitude en radians
    gl.point.position.set(Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo)).multiplyScalar(1.001); // sur la sphère
    gl.point.scale.setScalar(6 / R); // 6 pixels quel que soit le zoom
    gl.point.visible = true;
  }
  gl.rend.render(gl.scene, gl.cam); // dessine
}

// Signale un geste en cours : dessin léger, puis dessin net 150 ms après le dernier mouvement.
function geste(): void {
  enGeste = true; // dessin léger
  window.clearTimeout(minuteurRepos); // repousse le retour au net
  minuteurRepos = window.setTimeout(() => {
    enGeste = false; // retour au détail
    dernierCalcul = 0; // force le calcul du pays
    demander(); // dessin net
  }, 150);
}

// Demande un dessin au prochain rafraîchissement (au plus un par image).
function demander(): void {
  if (enGeste && gl) {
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
    dessiner(); // dessin net 2D
    canvas.style.visibility = 'visible'; // montre le net
    glCanvas.style.visibility = 'hidden';
  });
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
      if (recentrer) vue = centrerSur(vue, position.lon, position.lat); // amène le globe sur toi
      info.textContent = 'Le point bleu est ta position réelle.'; // explication
      demander(); // redessine
    },
    () => {
      info.textContent = 'Position refusée ou introuvable : le point bleu n’est pas affiché.'; // refus
    },
    { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
  );
}

// Charge les pays (fichier séparé, chargé à la première ouverture de l'écran).
async function charger(): Promise<void> {
  if (paysLeger.length > 0) return; // déjà fait
  info.textContent = 'Chargement du globe…'; // attente
  const leger = (await import('world-atlas/countries-110m.json')).default as unknown as Topology; // version simplifiée
  paysLeger = (feature(leger, leger.objects.countries) as unknown as FeatureCollection).features as Pays[]; // pays simples
  frontieresLeger = mesh(leger, leger.objects.countries as never, (a, b) => a !== b) as MultiLineString; // frontières simples
  pays = paysLeger; // en attendant le détail
  frontieres = frontieresLeger;
  demander(); // premier dessin
  majTexture(); // texture simplifiée tout de suite
  const donnees = (await import('world-atlas/countries-50m.json')).default as unknown as Topology; // fichier des pays
  const collection = feature(donnees, donnees.objects.countries) as unknown as FeatureCollection; // pays
  pays = collection.features as Pays[]; // liste
  frontieres = mesh(donnees, donnees.objects.countries as never, (a, b) => a !== b) as MultiLineString; // frontières communes
  majTexture(); // texture détaillée
  info.textContent = 'Tourne le globe au doigt ou à la souris ; pince ou molette pour zoomer.'; // aide courte
  demander(); // dessine
}

// Branche les gestes : un pointeur tourne, deux pointeurs zooment, la molette zoome.
function brancherGestes(): void {
  const zone = canvas.parentElement!; // les gestes sont reçus par la zone (les deux calques s'effacent à tour de rôle)
  const pointeurs = new Map<number, { x: number; y: number }>(); // pointeurs actifs
  let ecart = 0; // distance entre deux doigts
  zone.addEventListener('pointerdown', (e) => {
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
      vue = tourner(vue, apres.x - avant.x, apres.y - avant.y, rayon()); // tourne
    } else if (pointeurs.size === 2) {
      const [a, b] = [...pointeurs.values()]; // les deux doigts
      const d = Math.hypot(a.x - b.x, a.y - b.y); // nouvelle distance
      geste(); // dessin léger
      if (ecart > 0) vue = zoomer(vue, d / ecart); // pince
      ecart = d; // mémorise
    }
    demander(); // redessine
  });
  const fin = (e: PointerEvent) => {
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
      vue = zoomer(vue, Math.exp(-e.deltaY * 0.0015)); // zoom progressif
      demander(); // redessine
    },
    { passive: false },
  );
}

// Initialise l'écran Carte (globe).
export function initGlobe(): void {
  canvas = byId('globe-canvas') as HTMLCanvasElement; // zone de dessin
  glCanvas = byId('globe-gl') as HTMLCanvasElement; // zone 3D
  creerGL(); // scène 3D
  info = byId('globe-info'); // ligne d'information
  brancherGestes(); // gestes
  byId('globe-position').addEventListener('click', () => localiser(true)); // bouton « Ma position »
  byId('globe-monde').addEventListener('click', () => {
    vue = { ...vue, zoom: 1 }; // globe entier
    demander(); // redessine
  });
  new ResizeObserver(demander).observe(canvas); // redessine si la taille change
  onScreenShown('carte', () => {
    void charger(); // charge les pays au premier affichage
    if (!position) localiser(true); // première fois : va chercher la position
    demander(); // dessine
  });
}
