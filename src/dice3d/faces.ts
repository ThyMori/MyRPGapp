// Faces des dés : direction de chaque face, sens de lecture du texte, valeur écrite dessus.
import { DodecahedronGeometry, Vector3 } from 'three'; // géométrie du d12 et vecteurs 3D
import type { FeatFace } from '../rules/tor'; // faces possibles du dé du Destin

// Description d'une face.
export interface FaceInfo {
  normal: Vector3; // direction perpendiculaire à la face, vers l'extérieur
  up: Vector3; // « haut » du texte écrit sur la face (perpendiculaire à normal)
  center: Vector3; // centre de la face
}

// Clé d'arrondi pour reconnaître deux sommets identiques malgré les imprécisions de calcul.
const cle = (v: Vector3) => `${v.x.toFixed(4)}|${v.y.toFixed(4)}|${v.z.toFixed(4)}`;

// Les 12 faces d'un dodécaèdre de rayon 1. Chaque face pentagonale est faite de 3 triangles : on les regroupe par direction.
export function dodecaFaces(): FaceInfo[] {
  const g = new DodecahedronGeometry(1, 0); // dodécaèdre de rayon 1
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
  return faces; // 12 faces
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
