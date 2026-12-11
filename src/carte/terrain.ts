// Rendu continu du terrain, façon carte de jeu de stratégie : couleurs qui se fondent d'un sol à l'autre, frontières irrégulières,
// relief ombré, textures de bois, de champs et d'eau. Calcul par petits carrés de pixels dans une image réduite. Fonctions pures.
import { depuisPixel, voisins, type Hex } from './hex'; // grille

export type RVB = [number, number, number]; // couleur rouge, vert, bleu (0 à 255)

// Ce que le rendu doit savoir d'une case.
export interface InfoCase {
  rvb: RVB; // couleur de base
  alt: number | null; // altitude connue (m)
  voile: number; // assombrissement 0 à 1
  tex: 'foret' | 'champ' | 'eau' | 'marais' | 'prairie' | 'friche' | 'urbain' | 'parchemin' | 'inconnu' | 'neutre'; // texture à appliquer
}

// Bruit de valeur lisse dans [0, 1[ (même entrée = même sortie).
export function bruit(x: number, y: number): number {
  const xi = Math.floor(x); const yi = Math.floor(y); // coin de la maille
  const fx = x - xi; const fy = y - yi; // position dans la maille
  const h = (a: number, b: number) => { let n = (Math.imul(a, 374761393) + Math.imul(b, 668265263)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }; // hasard par coin
  const u = fx * fx * (3 - 2 * fx); const v = fy * fy * (3 - 2 * fy); // lissage
  const a = h(xi, yi) + (h(xi + 1, yi) - h(xi, yi)) * u; // bord haut
  const b = h(xi, yi + 1) + (h(xi + 1, yi + 1) - h(xi, yi + 1)) * u; // bord bas
  return a + (b - a) * v; // mélange
}

// Bruit fractal : plusieurs échelles superposées, dans [0, 1[ environ.
export function fbm(x: number, y: number, octaves = 3): number {
  let s = 0; let a = 0.5; let f = 1; let tot = 0; // somme, amplitude, fréquence
  for (let i = 0; i < octaves; i++) { s += a * bruit(x * f, y * f); tot += a; a *= 0.5; f *= 2.03; } // chaque octave plus fine
  return s / tot;
}

// Paramètres de la vue.
export interface Vue {
  cx: number; cy: number; // centre en mètres
  echelle: number; // pixels par mètre
  w: number; h: number; // taille en pixels CSS
  rayon: number; // rayon d'une case en mètres
}

// Altitude lissée en un point : moyenne pondérée de la case et de ses voisines (poids = 1 / distance²).
function altitudeLissee(x: number, y: number, rayon: number, alts: Map<number, number>): number | null {
  const c = depuisPixel(x, y, rayon); // case du point
  let somme = 0; let poids = 0; // cumul
  for (const n of [c, ...voisins(c)]) {
    const a = alts.get(n.q * 100003 + n.r); // altitude de cette case
    if (a === undefined) continue; // inconnue
    const px = rayon * Math.sqrt(3) * (n.q + n.r / 2); const py = rayon * 1.5 * n.r; // centre de la case
    const w = 1 / ((x - px) ** 2 + (y - py) ** 2 + 2500); // plus près = plus de poids
    somme += a * w; poids += w; // cumule
  }
  return poids > 0 ? somme / poids : null; // rien de connu
}

// Remplit une image réduite (pas de `pas` pixels) avec le terrain.
export function rendreTerrain(img: ImageData, v: Vue, pas: number, info: (h: Hex) => InfoCase, alts: Map<number, number>): void {
  const nw = img.width; const nh = img.height; // taille de l'image réduite
  const hauteur = new Float32Array(nw * nh); // relief de chaque échantillon
  const couleur = new Float32Array(nw * nh * 3); // couleur de chaque échantillon
  const voileT = new Float32Array(nw * nh); // voile de chaque échantillon
  const connu = new Uint8Array(nw * nh); // 1 si le relief est connu à cet endroit
  const R = v.rayon; // rayon d'une case
  for (let j = 0; j < nh; j++) {
    for (let i = 0; i < nw; i++) {
      const x = ((i + 0.5) * pas - v.w / 2) / v.echelle + v.cx; // pixel → mètres vers l'est
      const y = ((j + 0.5) * pas - v.h / 2) / v.echelle + v.cy; // pixel → mètres vers le sud
      let r = 0; let g = 0; let b = 0; let vo = 0; // couleur moyenne et voile
      let tex: InfoCase['tex'] = 'neutre'; // texture dominante
      const N = 4; // quatre échantillons déformés : les frontières deviennent irrégulières et douces
      for (let k = 0; k < N; k++) {
        const dx = (fbm(x / 90 + k * 17.3, y / 90 + k * 5.1, 2) - 0.5) * R * 0.9; // déformation vers l'est
        const dy = (fbm(x / 90 + k * 3.7 + 50, y / 90 + k * 11.9, 2) - 0.5) * R * 0.9; // déformation vers le sud
        const ic = info(depuisPixel(x + dx, y + dy, R)); // case vue à travers la déformation
        r += ic.rvb[0]; g += ic.rvb[1]; b += ic.rvb[2]; vo += ic.voile; // cumule
        if (k === 0) tex = ic.tex; // la première sert pour la texture
      }
      r /= N; g /= N; b /= N; vo /= N; // moyenne
      const idx = j * nw + i; // position
      // Textures propres à chaque sol.
      let m = 1; // multiplicateur de luminosité
      const grain = fbm(x / 14, y / 14, 3); // grain fin
      const large = fbm(x / 160, y / 160, 3); // grandes taches
      m *= 0.8 + 0.2 * large; // variation douce de la couleur, un peu assombrie
      if (tex === 'foret') m *= 0.72 + 0.55 * fbm(x / 9, y / 9, 3); // sous-bois tacheté
      else if (tex === 'champ') { const u = (x * 0.9 + y * 0.43) / 26; m *= (Math.sin(u * Math.PI * 2) > 0 ? 1.08 : 0.92) * (0.95 + 0.1 * grain); } // sillons
      else if (tex === 'eau') m *= 0.9 + 0.2 * fbm(x / 40, y / 120, 3); // reflets allongés
      else if (tex === 'marais') m *= 0.85 + 0.3 * fbm(x / 22, y / 22, 3); // taches d'eau et d'herbe
      else if (tex === 'prairie') m *= 0.92 + 0.16 * grain; // herbe
      else if (tex === 'friche') m *= 0.8 + 0.4 * grain; // cailloux et broussailles
      else if (tex === 'urbain') m *= 0.9 + 0.2 * grain; // pavés
      else if (tex === 'parchemin') m *= 0.85 + 0.3 * fbm(x / 30, y / 30, 3); // grain du parchemin
      couleur[idx * 3] = r * m; couleur[idx * 3 + 1] = g * m; couleur[idx * 3 + 2] = b * m; // couleur modulée
      voileT[idx] = vo; // voile
      const a = altitudeLissee(x, y, R, alts); // relief lissé
      hauteur[idx] = a === null ? 0 : a + (fbm(x / 120, y / 120, 3) - 0.5) * 2.5; // un léger relief fin pour que l'ombrage ne soit pas plat
      connu[idx] = a === null ? 0 : 1; // relief connu ?
    }
  }
  for (let j = 0; j < nh; j++) {
    for (let i = 0; i < nw; i++) {
      const idx = j * nw + i; // position
      const hx = hauteur[j * nw + Math.min(nw - 1, i + 1)] - hauteur[j * nw + Math.max(0, i - 1)]; // pente est-ouest
      const hy = hauteur[Math.min(nh - 1, j + 1) * nw + i] - hauteur[Math.max(0, j - 1) * nw + i]; // pente nord-sud
      const metres = (2 * pas) / v.echelle; // distance horizontale entre les deux échantillons (m)
      const ombre = connu[idx] ? Math.max(-0.3, Math.min(0.3, (-(hx + hy) / metres) * 5)) : 0; // lumière venant du nord-ouest, relief exagéré
      const l = 1 + ombre; // luminosité due au relief
      const vo = voileT[idx]; // voile
      const k = (1 - vo) * l; // total
      const p = idx * 4; // pixel dans l'image
      img.data[p] = Math.max(0, Math.min(255, couleur[idx * 3] * k + 8 * vo)); // rouge
      img.data[p + 1] = Math.max(0, Math.min(255, couleur[idx * 3 + 1] * k + 9 * vo)); // vert
      img.data[p + 2] = Math.max(0, Math.min(255, couleur[idx * 3 + 2] * k + 12 * vo)); // bleu
      img.data[p + 3] = 255; // opaque
    }
  }
}
