// Modèles 3D des objets du globe (arbres, maisons…), fabriqués ici en code : aucun fichier, aucune licence à gérer.
import * as THREE from 'three'; // 3D
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'; // assemble des formes en une seule
import { OBJETS } from './props'; // sortes d'objets

// Colore toute une forme d'une seule couleur (couleur par sommet).
function colorer(geo: THREE.BufferGeometry, couleur: number): THREE.BufferGeometry {
  const c = new THREE.Color(couleur); // couleur voulue
  const n = geo.getAttribute('position').count; // nombre de sommets
  const arr = new Float32Array(n * 3); // couleur de chaque sommet
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; } // même couleur partout
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo.index ? geo.toNonIndexed() : geo; // toutes les formes sans index pour pouvoir les assembler
}

// Assemble des formes colorées ; l'axe « haut » de three (Y) devient l'axe Z de la carte (vers l'observateur).
function assembler(formes: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(formes.map((f) => f.index ? f.toNonIndexed() : f))!; // une seule forme
  g.rotateX(Math.PI / 2); // Y → Z
  return g;
}

// Un modèle par sorte d'objet, d'environ 1 unité de haut, posé sur le plan z = 0.
export function modeles(): THREE.BufferGeometry[] {
  const m: Record<string, THREE.BufferGeometry> = {};
  // Arbre : tronc brun et deux cônes verts.
  m.arbre = assembler([
    colorer(new THREE.CylinderGeometry(0.07, 0.09, 0.3, 6).translate(0, 0.15, 0), 0x6b4a2b),
    colorer(new THREE.ConeGeometry(0.34, 0.6, 7).translate(0, 0.55, 0), 0x2f7d3a),
    colorer(new THREE.ConeGeometry(0.24, 0.45, 7).translate(0, 0.9, 0), 0x3d9448),
  ]);
  // Maison : murs crème et toit rouge à quatre pans.
  m.maison = assembler([
    colorer(new THREE.BoxGeometry(0.6, 0.35, 0.45).translate(0, 0.175, 0), 0xe9dcc6),
    colorer(new THREE.ConeGeometry(0.5, 0.32, 4).rotateY(Math.PI / 4).scale(1.05, 1, 0.8).translate(0, 0.51, 0), 0xb5523b),
  ]);
  // Pied de vigne : petit buisson vert avec des grappes violettes.
  m.vigne = assembler([
    colorer(new THREE.IcosahedronGeometry(0.2, 0).translate(0, 0.2, 0), 0x7f9d3f),
    colorer(new THREE.IcosahedronGeometry(0.1, 0).translate(0.12, 0.1, 0.08), 0x7b3fa0),
  ]);
  // Buisson de bruyère.
  m.buisson = assembler([colorer(new THREE.IcosahedronGeometry(0.22, 0).translate(0, 0.18, 0), 0xa0689a)]);
  // Rocher gris.
  m.rocher = assembler([colorer(new THREE.DodecahedronGeometry(0.26, 0).scale(1, 0.75, 1).translate(0, 0.2, 0), 0x9a9a98)]);
  // Meule de foin.
  m.meule = assembler([
    colorer(new THREE.CylinderGeometry(0.22, 0.24, 0.26, 8).translate(0, 0.13, 0), 0xd9b44a),
    colorer(new THREE.ConeGeometry(0.22, 0.18, 8).translate(0, 0.35, 0), 0xc99a35),
  ]);
  // Feuillu : tronc brun et couronne ronde faite de trois boules.
  m.feuillu = assembler([
    colorer(new THREE.CylinderGeometry(0.07, 0.1, 0.4, 6).translate(0, 0.2, 0), 0x6b4a2b),
    colorer(new THREE.IcosahedronGeometry(0.34, 1).translate(0, 0.68, 0), 0x4f9a45),
    colorer(new THREE.IcosahedronGeometry(0.24, 1).translate(0.2, 0.55, 0.08), 0x5fae52),
    colorer(new THREE.IcosahedronGeometry(0.22, 1).translate(-0.18, 0.6, -0.1), 0x44873c),
  ]);
  // Palmier : tronc légèrement penché et palmes en éventail.
  const palmes: THREE.BufferGeometry[] = [colorer(new THREE.CylinderGeometry(0.04, 0.07, 0.8, 6).translate(0, 0.4, 0), 0x8a6a45)];
  for (let k = 0; k < 6; k++) palmes.push(colorer(new THREE.ConeGeometry(0.07, 0.5, 4).rotateZ(Math.PI / 2.6).translate(0.22, 0, 0).rotateY((k * Math.PI) / 3).translate(0, 0.85, 0), 0x3f9a3a)); // une palme
  m.palmier = assembler(palmes);
  // Conifère sous la neige : branches basses vertes, haut blanc.
  m.arbreNeige = assembler([
    colorer(new THREE.CylinderGeometry(0.07, 0.09, 0.3, 6).translate(0, 0.15, 0), 0x5a4a3a),
    colorer(new THREE.ConeGeometry(0.34, 0.6, 7).translate(0, 0.55, 0), 0x2f6a3a),
    colorer(new THREE.ConeGeometry(0.28, 0.4, 7).translate(0, 0.78, 0), 0xdfe9ee),
    colorer(new THREE.ConeGeometry(0.18, 0.36, 7).translate(0, 1.0, 0), 0xf4f8fb),
  ]);
  // Feuillu nu (hiver) : tronc et branches sans feuilles.
  const nu: THREE.BufferGeometry[] = [colorer(new THREE.CylinderGeometry(0.05, 0.09, 0.55, 5).translate(0, 0.275, 0), 0x6b5a48)];
  for (let k = 0; k < 5; k++) nu.push(colorer(new THREE.CylinderGeometry(0.012, 0.035, 0.5, 4).translate(0, 0.25, 0).rotateZ(0.7).rotateY((k * 2 * Math.PI) / 5).translate(0, 0.45, 0), 0x6b5a48)); // une branche
  m.feuilluNu = assembler(nu);
  return OBJETS.map((o) => m[o]);
}

// Les objets en instances (un seul dessin par sorte d'objet), avec une lumière douce.
export function creerObjets(capacite: number): { groupe: THREE.Group; meshes: THREE.InstancedMesh[] } {
  const groupe = new THREE.Group(); // tout l'ensemble
  const matiere = new THREE.MeshLambertMaterial({ vertexColors: true }); // lumière simple, couleurs des sommets
  const meshes = modeles().map((g) => {
    const mesh = new THREE.InstancedMesh(g, matiere, capacite); // une sorte d'objet
    mesh.frustumCulled = false; // les positions changent à chaque image
    mesh.count = 0; // aucun au départ
    mesh.renderOrder = 2; // après le globe
    groupe.add(mesh);
    return mesh;
  });
  groupe.visible = false; // caché jusqu'à ce qu'il y ait de quoi montrer
  return { groupe, meshes };
}
