// Scène 3D des dés (Three.js), partagée par tous les jets : UN SEUL contexte WebGL (important sur téléphone). Elle dessine un jet à la fois
// dans un canevas 2D (celui du jet, posé sur la table) : immobile ou en train de rouler. Chargée à la demande (import dynamique).
import {
  ACESFilmicToneMapping, AmbientLight, DirectionalLight, Group, HemisphereLight, Matrix4, Mesh, MeshStandardMaterial, OrthographicCamera, PCFSoftShadowMap,
  PlaneGeometry, PMREMGenerator, Quaternion, Scene, ShadowMaterial, SRGBColorSpace, Vector3, WebGLRenderer, type BufferGeometry, type Texture,
} from 'three'; // briques de la 3D
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'; // pièce de reflets
import { type DePhysique, type Forme, type Matiere } from '../table/des'; // dés de la table
import type { PoseDe } from '../table/jets'; // places des dés
import { tetraCoins, tetraSommets, type FaceInfo } from './faces'; // faces
import { cadreRepos, cadreRoule, pixelsParUnite, type Cadre } from './cadre'; // cadres
import { materiauCorps } from './corps'; // matière du corps
import { fabriquerEtiquette, type Coin, type Etiquette } from './etiquettes'; // gravures
import { FORMES, indiceFace } from './formes'; // formes
import { dureeJet, etatVol, planVol, type Vol } from './mouvement'; // mouvement
import { quaternionForFace } from './orientation'; // orientation d'arrivée
import { MeshBasicMaterial } from 'three'; // voile des dés écartés
import { roundedPolyhedron } from './rounded'; // corps arrondis
import type { Rgb } from './matieres'; // couleurs

const TILT = (14 * Math.PI) / 180; // inclinaison de la caméra (de la verticale) : on voit un peu les côtés des dés
const DEMI_UNITE = 2.1; // une unité de la scène = taille du dé / 2,2

// Ce qu'il faut pour dessiner un jet.
export interface ParamsJet {
  des: DePhysique[]; // dés physiques
  poses: PoseDe[]; // places (repère du canevas, relatives au centre du jet)
  taille: number; // taille d'un dé (unités du canevas)
  matiere: Matiere; // matière
  couleur: Rgb; // couleur du corps
  encre: string; // couleur des gravures (CSS)
  zoom: number; // zoom de la table (pour la netteté)
  graine: number; // varie le motif d'un jet à l'autre
}

interface Modele { forme: Forme; geo: BufferGeometry; faces: FaceInfo[]; valeurs: number[]; reposY: number; echelle: number; rayon: number; etiquette: number; coins?: Coin[][]; sommets?: { dir: Vector3; n: number }[] }
interface DeVue { groupe: Group; modele: Modele; finale: Quaternion; vol?: Vol; materiaux: { dispose(): void }[] }

export class SceneDes {
  private rendu: WebGLRenderer;
  private scene = new Scene();
  private camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  private lumiere = new DirectionalLight(0xfff1de, 2.6);
  private sol = new Mesh(new PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new ShadowMaterial({ opacity: 0.42 }));
  private modeles = new Map<Forme, Modele>();
  private etiquettes = new Map<string, Etiquette>();
  private matEtiq = new Map<string, MeshStandardMaterial>();
  private plans = new Map<number, PlaneGeometry>();
  private env: Texture | null = null;
  private vivantes = new Set<DeVue>(); // tous les dés présents dans la scène (plusieurs jets peuvent rouler en même temps)

  // Crée la scène ; null si le navigateur ne sait pas faire de 3D.
  static creer(): SceneDes | null {
    try { return new SceneDes(); } catch (e) { console.warn('3D indisponible :', e); return null; }
  }

  private constructor() {
    const toile = document.createElement('canvas');
    this.rendu = new WebGLRenderer({ canvas: toile, antialias: true, alpha: true });
    this.rendu.setPixelRatio(1); this.rendu.setClearColor(0x000000, 0); this.rendu.outputColorSpace = SRGBColorSpace;
    this.rendu.toneMapping = ACESFilmicToneMapping; this.rendu.toneMappingExposure = 1.05;
    this.rendu.shadowMap.enabled = true; this.rendu.shadowMap.type = PCFSoftShadowMap;
    this.scene.add(new HemisphereLight(0xffffff, 0x6b5a48, 0.7), new AmbientLight(0xffffff, 0.25));
    this.lumiere.castShadow = true; this.lumiere.shadow.mapSize.set(1024, 1024); this.lumiere.shadow.bias = -0.0004; this.lumiere.shadow.radius = 5;
    this.scene.add(this.lumiere, this.lumiere.target);
    this.sol.receiveShadow = true; this.scene.add(this.sol);
    const pm = new PMREMGenerator(this.rendu); this.env = pm.fromScene(new RoomEnvironment(), 0.04).texture; this.scene.environment = this.env; this.scene.environmentIntensity = 0.55; pm.dispose();
  }

  // ---------- Modèles ----------
  private modele(forme: Forme): Modele {
    let m = this.modeles.get(forme);
    if (m) return m;
    const f = FORMES[forme], faces = f.faces(), dist = faces[0].normal.dot(faces[0].center);
    m = {
      forme, geo: roundedPolyhedron(faces.map((x) => x.normal), dist, f.arrondi), faces, valeurs: f.valeurs(faces), reposY: dist * f.echelle, echelle: f.echelle, rayon: f.echelle, etiquette: f.etiquette,
      coins: f.sommets ? tetraCoins(faces).map((l) => l.map((c) => ({ x: c.x / f.etiquette, y: c.y / f.etiquette, n: c.n }))) : undefined, sommets: f.sommets ? tetraSommets() : undefined,
    };
    this.modeles.set(forme, m); return m;
  }
  private planEtiquette(c: number): PlaneGeometry { let g = this.plans.get(c); if (!g) { g = new PlaneGeometry(c, c); this.plans.set(c, g); } return g; }
  private materiauEtiquette(m: Modele, i: number, encre: string): MeshStandardMaterial {
    const valeur = m.valeurs[i], cle = `${m.forme}|${valeur}|${encre}`;
    let mat = this.matEtiq.get(cle);
    if (!mat) {
      if (this.etiquettes.size > 160) this.viderEtiquettes(); // borne la mémoire (changements de couleur répétés)
      const t = fabriquerEtiquette(m.forme, valeur, encre, m.coins?.[i]); this.etiquettes.set(cle, t);
      mat = new MeshStandardMaterial({ map: t.map, normalMap: t.normal, roughness: 0.45, metalness: 0.05, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
      this.matEtiq.set(cle, mat);
    }
    return mat;
  }
  private viderEtiquettes(): void { for (const t of this.etiquettes.values()) { t.map.dispose(); t.normal.dispose(); } for (const m of this.matEtiq.values()) m.dispose(); this.etiquettes.clear(); this.matEtiq.clear(); }

  // Orientation qui montre le résultat vers le haut (d4 : le sommet marqué pointe vers le haut).
  private orientation(m: Modele, p: DePhysique, yaw: number): Quaternion {
    if (m.sommets) {
      const dir = (m.sommets.find((x) => x.n === p.face) ?? m.sommets[0]).dir, ref = Math.abs(dir.y) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
      return quaternionForFace(dir, ref.sub(dir.clone().multiplyScalar(ref.dot(dir))).normalize(), yaw);
    }
    const f = m.faces[indiceFace(m.forme, m.valeurs, p.face)];
    return quaternionForFace(f.normal, f.up, yaw);
  }

  // ---------- Construction d'un jet ----------
  private construire(pj: ParamsJet): DeVue[] {
    const U = pj.taille / DEMI_UNITE;
    return pj.des.map((p, i) => {
      const m = this.modele(p.forme), pose = pj.poses[i] ?? { dx: 0, dy: 0, rot: 0 };
      const groupe = new Group(), corps = materiauCorps(pj.matiere, pj.couleur, pj.graine + i * 0.37, 1), mats: { dispose(): void }[] = [corps];
      const mesh = new Mesh(m.geo, corps); mesh.castShadow = true; groupe.add(mesh);
      m.faces.forEach((f, k) => {
        const e = new Mesh(this.planEtiquette(m.etiquette), this.materiauEtiquette(m, k, pj.encre));
        e.position.copy(f.center).addScaledVector(f.normal, 0.004);
        e.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(f.up, f.normal).normalize(), f.up, f.normal));
        groupe.add(e);
      });
      if (p.ecarte) { // dé écarté (avantage / désavantage) : un voile sombre le ternit, gravures comprises
        const voile = new Mesh(m.geo, new MeshBasicMaterial({ color: 0x14161a, transparent: true, opacity: 0.55, depthWrite: false })); voile.scale.setScalar(1.015); groupe.add(voile); mats.push(voile.material);
      }
      groupe.scale.setScalar(m.echelle); groupe.position.set(pose.dx / U, m.reposY, pose.dy / U);
      this.scene.add(groupe);
      const vue: DeVue = { groupe, modele: m, finale: this.orientation(m, p, (-pose.rot * Math.PI) / 180), materiaux: mats };
      groupe.quaternion.copy(vue.finale); // posé : la face du résultat est dessus
      this.vivantes.add(vue);
      return vue;
    });
  }
  private defaire(vues: DeVue[]): void { for (const v of vues) { this.vivantes.delete(v); this.scene.remove(v.groupe); v.materiaux.forEach((m) => m.dispose()); } }

  // ---------- Dessin ----------
  // Règle caméra, lumière et sol sur un cadre ; règle la taille du canevas du jet ; rend et copie.
  private cadrer(c: Cadre, pj: ParamsJet, canevas: HTMLCanvasElement, ppuForce?: number): { U: number; w: number; h: number } {
    const U = pj.taille / DEMI_UNITE, ppu = ppuForce ?? pixelsParUnite(pj.zoom, Math.min(window.devicePixelRatio || 1, 2), c);
    const w = Math.max(2, Math.round(c.w * ppu)), h = Math.max(2, Math.round(c.h * ppu));
    if (canevas.width !== w || canevas.height !== h) { canevas.width = w; canevas.height = h; }
    canevas.style.cssText = `position:absolute;left:${c.x}px;top:${c.y}px;width:${c.w}px;height:${c.h}px;pointer-events:none`;
    this.rendu.setSize(w, h, false);
    const cx = (c.x + c.w / 2) / U, cz = (c.y + c.h / 2) / U, demiW = c.w / U / 2, demiH = (c.h / U / 2) * Math.cos(TILT);
    this.camera.left = -demiW; this.camera.right = demiW; this.camera.top = demiH; this.camera.bottom = -demiH;
    this.camera.position.set(cx, 60 * Math.cos(TILT), cz + 60 * Math.sin(TILT)); this.camera.up.set(0, 0, -1); this.camera.lookAt(cx, 0, cz); this.camera.updateProjectionMatrix();
    const etendue = Math.max(c.w, c.h) / U / 2 + 4;
    this.lumiere.position.set(cx - etendue * 0.6, etendue * 1.6, cz + etendue * 0.9); this.lumiere.target.position.set(cx, 0, cz); this.lumiere.target.updateMatrixWorld();
    const s = this.lumiere.shadow.camera; s.left = -etendue; s.right = etendue; s.top = etendue; s.bottom = -etendue; s.near = 0.5; s.far = etendue * 5; s.updateProjectionMatrix();
    this.sol.position.set(cx, 0, cz);
    return { U, w, h };
  }
  private copier(canevas: HTMLCanvasElement, w: number, h: number, vues: DeVue[]): void {
    for (const v of this.vivantes) v.groupe.visible = vues.includes(v); // seuls les dés de CE jet sont dessinés
    this.rendu.render(this.scene, this.camera);
    const x = canevas.getContext('2d'); if (!x) return;
    x.clearRect(0, 0, w, h); x.drawImage(this.rendu.domElement, 0, 0, w, h);
  }

  // Cadre qu'occupent les dés posés.
  cadre(pj: Pick<ParamsJet, 'poses' | 'taille'>): Cadre { return cadreRepos(pj.poses, pj.taille); }

  // Dessine le jet immobile.
  poser(canevas: HTMLCanvasElement, pj: ParamsJet): void {
    const vues = this.construire(pj);
    const { w, h } = this.cadrer(this.cadre(pj), pj, canevas);
    this.copier(canevas, w, h, vues);
    this.defaire(vues);
  }

  // Mini-rendu d'un jet pour une icône : le canevas prend la taille voulue (largeur en pixels CSS), sans position absolue.
  icone(canevas: HTMLCanvasElement, pj: ParamsJet, largeurCss: number): void {
    const vues = this.construire(pj), cadre = this.cadre(pj), dens = Math.min(window.devicePixelRatio || 1, 2);
    const ppu = (largeurCss * dens) / cadre.w;
    const { w, h } = this.cadrer(cadre, pj, canevas, ppu);
    this.copier(canevas, w, h, vues);
    this.defaire(vues);
    canevas.style.cssText = `width:${largeurCss}px;height:${(largeurCss * cadre.h) / cadre.w}px;pointer-events:none`;
  }

  // Fait rouler le jet jusqu'à sa place ; rend la durée (ms) et appelle `fin` quand les dés sont posés (le jet est alors redessiné immobile).
  lancer(canevas: HTMLCanvasElement, pj: ParamsJet, fin: () => void): number {
    const U = pj.taille / DEMI_UNITE, vues = this.construire(pj), cadre = cadreRoule(this.cadre(pj), pj.taille);
    const { w, h } = this.cadrer(cadre, pj, canevas);
    vues.forEach((v, i) => { const pose = pj.poses[i] ?? { dx: 0, dy: 0, rot: 0 }; v.vol = planVol({ x: pose.dx / U, z: pose.dy / U }, 5, Math.random); });
    const duree = dureeJet(vues.map((v) => v.vol as Vol));
    const t0 = performance.now(); let fini = false;
    const image = (): void => {
      const t = (performance.now() - t0) / 1000;
      let tous = true;
      for (const v of vues) { const e = etatVol(v.vol as Vol, t, v.finale, v.modele.reposY, v.modele.rayon * 1.0); v.groupe.position.set(e.x, e.y, e.z); v.groupe.quaternion.copy(e.q); if (!e.fini) tous = false; }
      this.cadrer(cadre, pj, canevas); // un autre jet a pu régler la caméra entre deux images
      this.copier(canevas, w, h, vues);
      if (!tous) { requestAnimationFrame(image); return; }
      if (fini) return; fini = true;
      this.defaire(vues); this.poser(canevas, pj); fin(); // fini : image immobile, plus petite
    };
    requestAnimationFrame(image);
    return duree * 1000;
  }
}
