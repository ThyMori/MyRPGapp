// Vue inclinée en perspective du sol (façon jeu de stratégie) : relief réel, texture du sol redessiné, brume au loin.
// Coordonnées locales en mètres autour d'une origine : x = est, y = nord, z = altitude exagérée (vers le haut).
import * as THREE from 'three'; // 3D
import { altitudeA, type GrilleRelief } from './relief'; // relief
import { hexasVisibles, sommetsHexa } from './hexa'; // cases du globe

export const EXAGERATION = 1; // relief à l'échelle réelle
export const INCLINAISON = (42 * Math.PI) / 180; // angle de la caméra au-dessus de l'horizon
const FOV = 35; // ouverture verticale de la caméra (degrés)
const RAYON_TERRE = 6371000; // mètres
const COTES = 128; // carrés du maillage par côté
const RAD = Math.PI / 180; // degrés → radians

export interface Bornes { lonMin: number; lonMax: number; yMin: number; yMax: number } // limites de la mosaïque (radians, ordonnée de Mercator)

// Ordonnée de Mercator (radians) d'une latitude en degrés.
function mercator(latDeg: number): number {
  return Math.log(Math.tan(Math.PI / 4 + (Math.max(-85, Math.min(85, latDeg)) * RAD) / 2)); // formule de Mercator
}

export class VueInclinee {
  scene = new THREE.Scene(); // scène du sol
  camera = new THREE.PerspectiveCamera(FOV, 1, 1, 1000); // caméra en perspective
  mesh: THREE.Mesh; // le sol
  grille: THREE.LineSegments; // contours des cases, posés sur le relief (cachés derrière les reliefs)
  private lon0 = 0; private lat0 = 0; private alt0 = 0; // origine locale
  private demi = 0; // demi-côté du maillage en mètres
  private cleMaillage = ''; // ce qui a servi à bâtir le maillage (pour savoir quand le refaire)
  private relief: GrilleRelief | null = null; // relief courant
  private w = 1; private h = 1; // taille de l'écran

  constructor(texture: THREE.Texture) {
    const matiere = new THREE.MeshLambertMaterial({ map: texture }); // sol éclairé
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), matiere);
    this.mesh.frustumCulled = false; // le maillage couvre toujours l'écran
    this.grille = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 })); // traits blancs
    this.grille.frustumCulled = false;
    this.scene.add(this.mesh, this.grille);
    const soleil = new THREE.DirectionalLight(0xfff1d6, 2.2); // soleil bas venant du sud-ouest
    soleil.position.set(-1.2, -1.6, 1.4);
    this.scene.add(soleil, new THREE.AmbientLight(0xcfe0ff, 1.15)); // lumière du ciel
    this.scene.background = new THREE.Color(0x3d5560); // brume au loin
    this.camera.up.set(0, 0, 1); // le haut est l'altitude
  }

  // Position locale (mètres) d'un point.
  local(lon: number, lat: number): { x: number; y: number } {
    return { x: (lon - this.lon0) * RAD * RAYON_TERRE * Math.cos(this.lat0 * RAD), y: (lat - this.lat0) * RAD * RAYON_TERRE }; // projection plane locale
  }

  // Altitude locale (mètres exagérés) d'un point.
  hauteur(lon: number, lat: number): number {
    return (altitudeA(this.relief, lon, lat) - this.alt0) * EXAGERATION; // relief par rapport à l'origine
  }

  // Met la scène à jour : maillage (si besoin) et caméra. largeurM = largeur de l'écran au centre, en mètres.
  placer(lon: number, lat: number, largeurM: number, w: number, h: number, relief: GrilleRelief | null, versionRelief: number, bornes: Bornes): boolean {
    this.w = w; this.h = h; this.relief = relief; // mémorise
    const demiFenetre = ((bornes.lonMax - bornes.lonMin) / 2) * RAYON_TERRE * Math.cos(lat * RAD) * 0.92; // demi-largeur de la mosaïque en mètres
    const demi = Math.max(500, Math.min(largeurM * 1.7, demiFenetre)); // demi-côté du sol
    const ecart = Math.hypot(this.local(lon, lat).x, this.local(lon, lat).y); // éloignement du centre par rapport à l'origine
    const cle = `${versionRelief}|${bornes.lonMin}|${bornes.yMin}|${bornes.lonMax}|${Math.round(Math.log2(demi) * 2)}`; // ce qui change le maillage
    if (cle !== this.cleMaillage || ecart > this.demi * 0.25 || this.demi === 0) {
      this.lon0 = lon; this.lat0 = lat; this.demi = demi; this.cleMaillage = cle; // nouvelle origine
      this.alt0 = altitudeA(relief, lon, lat); // altitude de référence
      this.batir(bornes); // refait le maillage
      this.tracerGrille(); // et les contours des cases
    }
    // Caméra : au-dessus et au sud du point visé, qui regarde vers le nord.
    const c = this.local(lon, lat); // point visé
    const cz = this.hauteur(lon, lat); // à son altitude
    this.camera.aspect = w / h;
    const tanH = Math.tan((FOV * RAD) / 2) * this.camera.aspect; // demi-ouverture horizontale
    const d = largeurM / 2 / tanH; // recul pour que la largeur voulue tienne dans l'écran
    this.camera.position.set(c.x, c.y - d * Math.cos(INCLINAISON), cz + d * Math.sin(INCLINAISON));
    this.camera.near = d * 0.05; this.camera.far = d * 10;
    this.camera.lookAt(c.x, c.y, cz);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    this.scene.fog = new THREE.Fog(0x3d5560, d * 1.6, d * 4.2); // brume au loin
    return true;
  }

  // Bâtit le maillage du sol : positions avec relief, coordonnées de texture dans la mosaïque.
  private batir(b: Bornes): void {
    const n = COTES + 1; // sommets par côté
    const pos = new Float32Array(n * n * 3); // positions
    const uv = new Float32Array(n * n * 2); // coordonnées de texture
    const idx = new Uint32Array(COTES * COTES * 6); // triangles
    const kLon = RAD * RAYON_TERRE * Math.cos(this.lat0 * RAD); // mètres par degré de longitude
    const kLat = RAD * RAYON_TERRE; // mètres par degré de latitude
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = -this.demi + (2 * this.demi * i) / COTES; // est
      const y = -this.demi + (2 * this.demi * j) / COTES; // nord
      const lon = this.lon0 + x / kLon; // longitude
      const lat = this.lat0 + y / kLat; // latitude
      const v = j * n + i; // numéro du sommet
      pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = (altitudeA(this.relief, lon, lat) - this.alt0) * EXAGERATION; // position
      uv[v * 2] = (lon * RAD - b.lonMin) / (b.lonMax - b.lonMin); // colonne de la mosaïque
      uv[v * 2 + 1] = (mercator(lat) - b.yMin) / (b.yMax - b.yMin); // ligne de la mosaïque (nord en haut)
    }
    let t = 0; // triangle courant
    for (let j = 0; j < COTES; j++) for (let i = 0; i < COTES; i++) {
      const a = j * n + i; const bb = a + 1; const c = a + n; const dd = c + 1; // coins du carré
      idx[t++] = a; idx[t++] = bb; idx[t++] = c; idx[t++] = bb; idx[t++] = dd; idx[t++] = c; // deux triangles, face vers le haut
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals(); // pour l'éclairage du relief
    this.mesh.geometry.dispose(); // libère l'ancien
    this.mesh.geometry = g;
  }

  // Contours des cases (1 km de centre à centre) sur toute la zone du maillage, en petits segments qui suivent le relief.
  private tracerGrille(): void {
    const km = this.demi / 1000; // demi-côté en km
    const cases = hexasVisibles(this.lon0, this.lat0, km, km); // cases de la zone
    const PAS = 3; // segments par côté
    const pts: number[] = []; // extrémités des segments (x, y, z)
    for (const hx of cases) {
      const s = sommetsHexa(hx); // sommets (lon, lat)
      for (let k = 0; k < 6; k++) {
        const a = s[k]; const b = s[(k + 1) % 6]; // un côté
        for (let i = 0; i < PAS; i++) {
          for (const f of [i / PAS, (i + 1) / PAS]) {
            const lon = a[0] + (b[0] - a[0]) * f; const lat = a[1] + (b[1] - a[1]) * f; // point du côté
            const l = this.local(lon, lat); // position locale
            pts.push(l.x, l.y, this.hauteur(lon, lat) + Math.max(10, this.demi * 0.015)); // un peu au-dessus du sol (le maillage est plus grossier que le relief)
          }
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
    this.grille.geometry.dispose();
    this.grille.geometry = g;
  }

  // Le point est-il sur le sol dessiné (à l'intérieur du maillage) ?
  contient(lon: number, lat: number): boolean {
    const p = this.local(lon, lat); // position locale
    return Math.abs(p.x) < this.demi * 0.95 && Math.abs(p.y) < this.demi * 0.95; // dans le carré du maillage
  }

  // Position à l'écran (pixels CSS) d'un point du sol ; null s'il est derrière la caméra.
  projeter(lon: number, lat: number, decalageZ = 0): [number, number] | null {
    const p = this.local(lon, lat); // position locale
    const v = new THREE.Vector3(p.x, p.y, this.hauteur(lon, lat) + decalageZ).project(this.camera); // coordonnées de l'écran (-1 à 1)
    if (v.z > 1 || v.z < -1) return null; // derrière la caméra ou trop loin
    return [((v.x + 1) / 2) * this.w, ((1 - v.y) / 2) * this.h];
  }
}
