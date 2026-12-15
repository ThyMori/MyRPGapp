// Faces des dés : direction de chaque face, sens de lecture du texte, valeur écrite dessus.
import { DodecahedronGeometry, IcosahedronGeometry, OctahedronGeometry, TetrahedronGeometry, Vector3, type BufferGeometry } from 'three'; // géométries des dés et vecteurs 3D
import type { FeatFace } from '../rules/tor'; // faces possibles du dé du Destin

// Description d'une face.
export interface FaceInfo {
  normal: Vector3; // direction perpendiculaire à la face, vers l'extérieur
  up: Vector3; // « haut » du texte écrit sur la face (perpendiculaire à normal)
  center: Vector3; // centre de la face
}

// Clé d'arrondi pour reconnaître deux sommets identiques malgré les imprécisions de calcul.
const cle = (v: Vector3) => `${v.x.toFixed(4)}|${v.y.toFixed(4)}|${v.z.toFixed(4)}`;

// Les faces d'un solide régulier de rayon 1 (centre à l'origine). Une face à plusieurs triangles (pentagone du d12) est regroupée par direction.
function facesDe(g: BufferGeometry): FaceInfo[] {
  const pos = g.getAttribute('position'); // sommets
  const index = g.getIndex(); // liste d'indices (peut être absente)
  const nbSommets = index ? index.count : pos.count; // nombre de sommets à parcourir
  const lire = (k: number) => new Vector3().fromBufferAttribute(pos, index ? index.getX(k) : k); // lit le sommet k
  const groupes: { normal: Vector3; sommets: Map<string, Vector3> }[] = []; // faces en construction
  for (let t = 0; t < nbSommets; t += 3) {
    const a = lire(t); // premier sommet du triangle
    const b = lire(t + 1); // deuxième
    const c = lire(t + 2); // troisième
    const n = new Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize(); // normale du triangle
    if (n.dot(a) < 0) n.negate(); // la normale doit pointer vers l'extérieur (le centre du dé est l'origine)
    let groupe = groupes.find((x) => x.normal.dot(n) > 0.999); // face déjà connue ?
    if (!groupe) {
      groupe = { normal: n, sommets: new Map() }; // nouvelle face
      groupes.push(groupe); // on l'ajoute
    }
    for (const s of [a, b, c]) groupe.sommets.set(cle(s), s); // mémorise les sommets distincts de la face
  }
  const faces: FaceInfo[] = groupes.map((gr) => {
    const sommets = [...gr.sommets.values()]; // sommets distincts
    const center = sommets.reduce((s, v) => s.add(v), new Vector3()).divideScalar(sommets.length); // centre = moyenne des sommets
    const vers = sommets[0].clone().sub(center); // direction du centre vers un sommet
    const up = vers.sub(gr.normal.clone().multiplyScalar(vers.dot(gr.normal))).normalize(); // composante perpendiculaire à la normale
    return { normal: gr.normal.clone(), up, center }; // description de la face
  });
  // Tri stable : de haut en bas, puis gauche-droite, pour que le même numéro tombe toujours sur la même face.
  faces.sort((p, q) => q.normal.y - p.normal.y || q.normal.x - p.normal.x || q.normal.z - p.normal.z);
  g.dispose(); // libère la géométrie temporaire
  return faces; // les faces triées
}

// Les 12 faces d'un dodécaèdre de rayon 1.
export function dodecaFaces(): FaceInfo[] {
  return facesDe(new DodecahedronGeometry(1, 0)); // d12
}

// Les 20 faces d'un icosaèdre de rayon 1 (d20).
export function icosaFaces(): FaceInfo[] {
  return facesDe(new IcosahedronGeometry(1, 0)); // d20
}

// Les 8 faces d'un octaèdre de rayon 1 (d8).
export function octaFaces(): FaceInfo[] {
  return facesDe(new OctahedronGeometry(1, 0)); // d8
}

// Les 4 faces d'un tétraèdre de rayon 1 (d4).
export function tetraFaces(): FaceInfo[] {
  return facesDe(new TetrahedronGeometry(1, 0)); // d4
}

// Les 4 sommets d'un tétraèdre de rayon 1, numérotés de 1 à 4 : sur un d4, le résultat est le numéro du sommet qui pointe vers le haut.
export function tetraSommets(): { dir: Vector3; n: number }[] {
  const g = new TetrahedronGeometry(1, 0); // tétraèdre
  const pos = g.getAttribute('position'); // sommets (répétés par triangle)
  const uniques = new Map<string, Vector3>(); // sommets distincts
  for (let i = 0; i < pos.count; i++) { const v = new Vector3().fromBufferAttribute(pos, i); uniques.set(cle(v), v); } // dédoublonne
  g.dispose(); // libère
  return [...uniques.values()].map((v, i) => ({ dir: v.normalize(), n: i + 1 })); // numéros 1 à 4
}

// Pour chaque face d'un d4 : ses 3 coins, avec le numéro du sommet et sa place dans le plan de la face (x à droite du texte, y vers le haut du texte, en unités du solide).
export function tetraCoins(faces: FaceInfo[]): { x: number; y: number; n: number }[][] {
  const sommets = tetraSommets(); // sommets numérotés
  return faces.map((f) => {
    const droite = new Vector3().crossVectors(f.up, f.normal).normalize(); // axe droit du texte
    return sommets
      .filter((s) => s.dir.dot(f.normal) > -0.5) // les 3 sommets de la face (le 4e est opposé à la face)
      .map((s) => { const d = s.dir.clone().sub(f.center); return { x: d.dot(droite), y: d.dot(f.up), n: s.n }; }); // position dans le plan de la face
  });
}

// Valeurs 1..n des faces d'un dé dont les faces vont par paires opposées (d6, d8, d20) : deux faces opposées font toujours n + 1.
export function valeursOpposees(faces: FaceInfo[]): number[] {
  const n = faces.length; // nombre de faces
  const valeurs: number[] = new Array(n).fill(0); // valeur de chaque face
  let v = 1; // prochaine valeur de la première moitié
  for (let i = 0; i < n; i++) {
    if (valeurs[i] > 0) continue; // déjà attribuée
    const j = faces.findIndex((f, k) => k !== i && f.normal.dot(faces[i].normal) < -0.999); // face opposée
    valeurs[i] = v; // une valeur
    valeurs[j] = n + 1 - v; // son complément
    v++;
  }
  return valeurs;
}

// Les 6 faces d'un cube de côté 1. L'ordre définit la valeur : voir CUBE_VALUES.
export function cubeFaces(): FaceInfo[] {
  const def: [number[], number[]][] = [
    [[0, 1, 0], [0, 0, -1]], // dessus : le haut du texte va vers l'arrière
    [[0, -1, 0], [0, 0, 1]], // dessous
    [[1, 0, 0], [0, 1, 0]], // droite
    [[-1, 0, 0], [0, 1, 0]], // gauche
    [[0, 0, 1], [0, 1, 0]], // devant
    [[0, 0, -1], [0, 1, 0]], // derrière
  ];
  return def.map(([n, u]) => {
    const normal = new Vector3(n[0], n[1], n[2]); // direction de la face
    return { normal, up: new Vector3(u[0], u[1], u[2]), center: normal.clone().multiplyScalar(0.5) }; // le centre est à une demi-arête
  });
}

// Valeurs d'un d6, dans l'ordre de cubeFaces() : deux faces opposées font toujours 7.
export const CUBE_VALUES: number[] = [1, 6, 2, 5, 3, 4];

// Valeurs du d12 du Destin : on associe les faces opposées par paires (1/10, 2/9, 3/8, 4/7, 5/6, Œil/Gandalf).
export function featValuesForFaces(faces: FaceInfo[]): FeatFace[] {
  const paires: [FeatFace, FeatFace][] = [[1, 10], [2, 9], [3, 8], [4, 7], [5, 6], ['eye', 'gandalf']]; // paires de faces opposées
  const valeurs: (FeatFace | undefined)[] = new Array(faces.length).fill(undefined); // valeur de chaque face
  let p = 0; // paire en cours
  for (let i = 0; i < faces.length; i++) {
    if (valeurs[i] !== undefined) continue; // face déjà attribuée
    const j = faces.findIndex((f, k) => k !== i && f.normal.dot(faces[i].normal) < -0.999); // face opposée
    valeurs[i] = paires[p][0]; // première valeur de la paire
    valeurs[j] = paires[p][1]; // seconde valeur sur la face opposée
    p++; // paire suivante
  }
  return valeurs as FeatFace[]; // toutes les faces ont une valeur
}

// Les 10 faces d'un d10 (trapézoèdre pentagonal) : cinq cerfs-volants vers le haut, cinq vers le bas.
// Deux anneaux de 5 sommets (rayon 1, hauteurs ±A) et deux pointes (hauteur ±H) ; H = A(1+c)/(1−c), c = cos 36°, rend chaque face plane.
const D10_A = 0.1056; // hauteur des anneaux
const D10_H = (D10_A * (1 + Math.cos(Math.PI / 5))) / (1 - Math.cos(Math.PI / 5)); // hauteur des pointes
export function trapezoFaces(): FaceInfo[] {
  const haut = new Vector3(0, D10_H, 0); // pointe du haut
  const bas = new Vector3(0, -D10_H, 0); // pointe du bas
  const anneau = (k: number, decale: boolean, y: number) => {
    const a = ((k + (decale ? 0.5 : 0)) * 2 * Math.PI) / 5; // angle du sommet
    return new Vector3(Math.cos(a), y, Math.sin(a)); // sommet de l'anneau
  };
  const faces: FaceInfo[] = []; // résultat
  for (let k = 0; k < 5; k++) {
    const u0 = anneau(k, false, D10_A); // sommet haut k
    const u1 = anneau(k + 1, false, D10_A); // sommet haut k+1
    const l0 = anneau(k, true, -D10_A); // sommet bas entre les deux
    const l1 = anneau(k + 1, true, -D10_A); // sommet bas suivant
    for (const [pointe, sommets] of [[haut, [haut, u0, l0, u1]], [bas, [bas, l0, u1, l1]]] as [Vector3, Vector3[]][]) {
      const centre = sommets.reduce((acc, v) => acc.add(v), new Vector3()).divideScalar(4); // centre = moyenne des 4 sommets
      const normal = new Vector3().crossVectors(sommets[1].clone().sub(sommets[0]), sommets[2].clone().sub(sommets[0])).normalize(); // normale par produit vectoriel
      if (normal.dot(centre) < 0) normal.negate(); // vers l'extérieur
      const vers = pointe.clone().sub(centre); // du centre vers la pointe de la face
      const up = vers.sub(normal.clone().multiplyScalar(vers.dot(normal))).normalize().negate(); // « haut du texte » : la pointe est en bas du chiffre
      faces.push({ normal, up, center: centre }); // la face
    }
  }
  return faces; // 10 faces
}

// Valeurs d'un d10 dans l'ordre de trapezoFaces() (0 à 9) : deux faces opposées font toujours 9.
export function trapezoValues(faces: FaceInfo[]): number[] {
  const valeurs: number[] = new Array(faces.length).fill(-1); // valeur de chaque face
  let v = 0; // prochaine valeur de la première moitié
  for (let i = 0; i < faces.length; i++) {
    if (valeurs[i] >= 0) continue; // déjà attribuée
    let j = -1; // face la plus opposée
    for (let k = 0; k < faces.length; k++) if (k !== i && valeurs[k] < 0 && (j < 0 || faces[k].normal.dot(faces[i].normal) < faces[j].normal.dot(faces[i].normal))) j = k; // plus petit produit scalaire = plus opposée
    valeurs[i] = v; // une valeur
    valeurs[j] = 9 - v; // son complément sur la face opposée
    v++;
  }
  return valeurs;
}
