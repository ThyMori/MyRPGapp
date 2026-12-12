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
  soleil = new THREE.DirectionalLight(0xfff1d6, 2.2); // le soleil
  ciel = new THREE.AmbientLight(0xcfe0ff, 1.15); // lumière du ciel
  private fond = new THREE.Color(0x3d5560); // couleur de la brume
  private relief: GrilleRelief | null = null; // relief courant
  private w = 1; private h = 1; // taille de l'écran

  // Réglages du shader d'eau (partagés avec le sol).
  uEau = { value: null as THREE.Texture | null }; // masque de l'eau (rouge = part d'eau)
  uTemps = { value: 0 }; // temps en secondes (animation des vagues)
  uSoleilDir = { value: new THREE.Vector3(0, 0, 1) }; // direction du soleil
  uSoleilCol = { value: new THREE.Color(1, 1, 1) }; // couleur du soleil
  uCiel = { value: new THREE.Color(0.6, 0.75, 0.9) }; // couleur du ciel reflété
  uNeige = { value: 99999 }; // altitude (m) de la limite des neiges
  uAlt0 = { value: 0 }; // altitude (m) de l'origine locale

  constructor(texture: THREE.Texture, masqueEau: THREE.Texture) {
    this.uEau.value = masqueEau;
    const matiere = new THREE.MeshLambertMaterial({ map: texture }); // sol éclairé
    matiere.onBeforeCompile = (sh) => this.ajouterEau(sh); // l'eau est dessinée par un shader
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), matiere);
    this.mesh.frustumCulled = false; // le maillage couvre toujours l'écran
    this.grille = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 })); // traits blancs
    this.grille.frustumCulled = false;
    this.scene.add(this.mesh, this.grille);
    this.soleil.position.set(-1.2, -1.6, 1.4);
    this.scene.add(this.soleil, this.ciel); // soleil et lumière du ciel
    this.scene.background = new THREE.Color(0x3d5560); // brume au loin
    this.camera.up.set(0, 0, 1); // le haut est l'altitude
  }

  // Position locale (mètres) d'un point.
  local(lon: number, lat: number): { x: number; y: number } {
    return { x: (lon - this.lon0) * RAD * RAYON_TERRE * Math.cos(this.lat0 * RAD), y: (lat - this.lat0) * RAD * RAYON_TERRE }; // projection plane locale
  }

  // Altitude réelle (mètres) d'un point.
  altitudeAbs(lon: number, lat: number): number {
    return altitudeA(this.relief, lon, lat); // relief lu dans les tuiles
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
      this.uAlt0.value = this.alt0; // pour la neige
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
    this.scene.fog = new THREE.Fog(this.fond, d * 1.6, d * 4.2); // brume au loin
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

  // Shader d'eau : vagues animées, reflet du ciel selon l'angle de vue (Fresnel), reflet du soleil, écume sur les rives, rives peu profondes plus claires.
  private ajouterEau(sh: { uniforms: Record<string, { value: unknown }>; vertexShader: string; fragmentShader: string }): void {
    sh.uniforms.uEau = this.uEau; sh.uniforms.uTemps = this.uTemps; sh.uniforms.uSoleilDir = this.uSoleilDir; sh.uniforms.uSoleilCol = this.uSoleilCol; sh.uniforms.uCiel = this.uCiel; sh.uniforms.uNeige = this.uNeige; sh.uniforms.uAlt0 = this.uAlt0; // réglages partagés
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLocal;') // position locale transmise
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocal = transformed;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vLocal;
        uniform sampler2D uEau; uniform float uTemps; uniform vec3 uSoleilDir; uniform vec3 uSoleilCol; uniform vec3 uCiel; uniform float uNeige; uniform float uAlt0;
        // hauteur des vagues (mètres) en un point
        float vague(vec2 p, float t) {
          return 0.50 * sin(p.x * 0.021 + t * 1.1 + sin(p.y * 0.013) * 2.0)
               + 0.45 * sin(p.y * 0.017 - t * 0.9 + p.x * 0.006)
               + 0.25 * sin((p.x + p.y) * 0.043 + t * 1.7)
               + 0.06 * sin(p.x * 0.11 + p.y * 0.08 + t * 2.4)
               + 0.05 * sin(p.x * 0.09 - p.y * 0.14 - t * 2.1);
        }
        float eauM; vec3 eauAjout; float eauFresnel;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        eauM = smoothstep(0.30, 0.62, texture2D(uEau, vMapUv).r); // part d'eau à cet endroit
        eauAjout = vec3(0.0); eauFresnel = 0.0;
        if (eauM > 0.001) {
          float prof = smoothstep(0.55, 1.0, texture2D(uEau, vMapUv).r); // 0 sur la rive, 1 en eau profonde
          vec3 eauCol = mix(vec3(0.20, 0.55, 0.62), vec3(0.04, 0.22, 0.45), prof); // peu profonde → profonde
          // pente des vagues (différences finies) → normale du plan d'eau
          float e0 = 2.0; vec2 p = vLocal.xy;
          float h0 = vague(p, uTemps);
          vec3 nE = normalize(vec3(-(vague(p + vec2(e0, 0.0), uTemps) - h0) / e0 * 2.4, -(vague(p + vec2(0.0, e0), uTemps) - h0) / e0 * 2.4, 1.0));
          vec3 vue = normalize(cameraPosition - vLocal); // direction vers la caméra
          float cosv = max(dot(nE, vue), 0.0);
          eauFresnel = 0.10 + 0.90 * pow(1.0 - cosv, 3.0); // plus de reflet en biais
          eauCol *= 0.80 + 0.45 * clamp(dot(nE, normalize(uSoleilDir)) * 0.5 + 0.5, 0.0, 1.0) + 0.05 * h0; // les creux et les crêtes des vagues se distinguent
          float hc = vague(p * 0.25, uTemps * 0.5); // grandes ondulations
          eauCol += vec3(0.07, 0.11, 0.10) * pow(abs(sin(hc * 2.2)), 8.0) * (0.3 + 0.7 * prof); // longues lignes claires mouvantes
          vec3 refl = reflect(-normalize(uSoleilDir), nE);
          float spec = pow(max(dot(refl, vue), 0.0), 90.0); // reflet du soleil
          // écume sur la rive
          float rive = smoothstep(0.30, 0.45, texture2D(uEau, vMapUv).r) * (1.0 - smoothstep(0.45, 0.62, texture2D(uEau, vMapUv).r));
          float ecume = rive * (0.55 + 0.45 * sin(uTemps * 1.6 + vague(p * 2.0, 0.0) * 4.0));
          diffuseColor.rgb = mix(diffuseColor.rgb, eauCol, eauM);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.98, 1.0), clamp(ecume, 0.0, 1.0) * 0.8);
          eauAjout = uSoleilCol * spec * 1.6 * (1.0 - ecume);
        }
        // Neige : au-dessus de la limite des neiges (altitude absolue = origine + hauteur locale), pas sur l'eau
        float altAbs = uAlt0 + vLocal.z;
        float neige = smoothstep(uNeige - 120.0, uNeige + 60.0, altAbs) * (1.0 - eauM);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.95, 1.0), neige * 0.88);`)
      .replace('#include <opaque_fragment>', `
        outgoingLight = mix(outgoingLight, uCiel * 0.9, eauFresnel * eauM * 0.65) + eauAjout * eauM; // reflet du ciel et du soleil sur l'eau
        #include <opaque_fragment>`);
  }

  // Éclairage selon la position du soleil (hauteur et direction en radians, direction depuis le nord vers l'est) : jour, crépuscule, nuit.
  eclairer(elevation: number, azimut: number): void {
    const jour = Math.max(0, Math.min(1, (elevation + 0.05) / 0.35)); // 0 la nuit, 1 en plein jour
    const crepuscule = Math.max(0, 1 - Math.abs(elevation) / 0.2); // 1 au lever et au coucher
    const el = Math.max(elevation, 0.12); // la lumière reste un peu rasante (le relief se voit)
    this.soleil.position.set(Math.sin(azimut) * Math.cos(el), Math.cos(azimut) * Math.cos(el), Math.sin(el)).multiplyScalar(1000); // direction du soleil
    this.soleil.color.set(0xfff1d6).lerp(new THREE.Color(0xff9a50), crepuscule); // plus orangé au lever et au coucher
    this.soleil.intensity = 2.4 * jour + 0.6 * crepuscule; // pas de soleil la nuit
    this.ciel.color.set(0x5a70b0).lerp(new THREE.Color(0xcfe0ff), jour); // ciel bleu nuit ou bleu clair
    this.ciel.intensity = 0.9 + 0.35 * jour + 0.25 * crepuscule; // clair de lune : la nuit reste lisible
    const fond = new THREE.Color(0x152038).lerp(new THREE.Color(0x3d5560), jour).lerp(new THREE.Color(0x8a5a4a), crepuscule * 0.35); // couleur de la brume
    (this.scene.background as THREE.Color).copy(fond);
    this.fond = fond; // pour la brume
    this.uSoleilDir.value.copy(this.soleil.position).normalize(); // pour le reflet sur l'eau
    this.uSoleilCol.value.copy(this.soleil.color).multiplyScalar(jour); // pas de reflet de soleil la nuit
    this.uCiel.value.copy(fond).lerp(new THREE.Color(0.7, 0.82, 0.95), jour * 0.7); // ciel reflété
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
