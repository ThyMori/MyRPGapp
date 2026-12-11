// Rendu continu du terrain, façon carte de jeu de stratégie : couleurs qui se fondent d'un sol à l'autre, frontières irrégulières,
// relief ombré, textures de bois, de champs et d'eau. Calcul par petits carrés de pixels dans une image réduite. Fonctions pures.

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

// Maillage des centres de cases visibles : retrouve vite la case la plus proche d'un point (les cases H3 sont presque des zones de Voronoï de leurs centres).
export interface Maillage {
  x: Float64Array; y: Float64Array; // centres en mètres (est, sud)
  pas: number; // taille d'un seau de la table de recherche (m)
  seaux: Map<number, number[]>; // indices des cases par seau
}

// Construit le maillage de centres (en mètres).
export function creerMaillage(xs: number[], ys: number[], pas: number): Maillage {
  const seaux = new Map<number, number[]>(); // table de recherche
  xs.forEach((x, i) => { const k = Math.floor(x / pas) * 65536 + Math.floor(ys[i] / pas); const l = seaux.get(k); if (l) l.push(i); else seaux.set(k, [i]); }); // range chaque centre dans son seau
  return { x: Float64Array.from(xs), y: Float64Array.from(ys), pas, seaux };
}

// Appelle `f(i, distance²)` pour chaque centre à moins de `rmax` du point.
export function autour(m: Maillage, x: number, y: number, rmax: number, f: (i: number, d2: number) => void): void {
  const bx = Math.floor(x / m.pas); const by = Math.floor(y / m.pas); // seau du point
  const n = Math.ceil(rmax / m.pas); // nombre de seaux à parcourir de chaque côté
  const r2 = rmax * rmax; // rayon au carré
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
    const l = m.seaux.get((bx + i) * 65536 + (by + j)); // centres de ce seau
    if (!l) continue;
    for (const k of l) { const d2 = (m.x[k] - x) ** 2 + (m.y[k] - y) ** 2; if (d2 <= r2) f(k, d2); } // à portée
  }
}

// Case la plus proche d'un point (-1 si aucune à moins de `rmax`).
export function plusProche(m: Maillage, x: number, y: number, rmax: number): number {
  let best = -1; let bd = Infinity; // meilleure case
  autour(m, x, y, rmax, (i, d2) => { if (d2 < bd) { bd = d2; best = i; } }); // garde la plus proche
  return best;
}

const INCONNU: InfoCase = { rvb: [11, 12, 14], alt: null, voile: 0, tex: 'inconnu' }; // en dehors de toute case

// Paramètres de la vue.
export interface Vue {
  cx: number; cy: number; // centre en mètres
  echelle: number; // pixels par mètre
  w: number; h: number; // taille en pixels CSS
  rayon: number; // rayon d'une case en mètres (arête)
}

// Altitude lissée en un point : moyenne pondérée des cases proches (poids = 1 / distance²). NaN = altitude inconnue.
function altitudeLissee(x: number, y: number, rayon: number, m: Maillage, alts: Float32Array): number | null {
  let somme = 0; let poids = 0; // cumul
  autour(m, x, y, rayon * 1.9, (i, d2) => {
    const a = alts[i]; // altitude de cette case
    if (Number.isNaN(a)) return; // inconnue
    const w = 1 / (d2 + 2500); // plus près = plus de poids
    somme += a * w; poids += w; // cumule
  });
  return poids > 0 ? somme / poids : null; // rien de connu
}

// Remplit une image réduite (pas de `pas` pixels) avec le terrain.
export function rendreTerrain(img: ImageData, v: Vue, pas: number, mai: Maillage, info: (i: number) => InfoCase, alts: Float32Array, rapide = false): void {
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
      const N = rapide ? 2 : 4; // échantillons déformés : les frontières deviennent irrégulières et douces (moins pendant un geste)
      for (let k = 0; k < N; k++) {
        const dx = (fbm(x / 90 + k * 17.3, y / 90 + k * 5.1, 2) - 0.5) * R * 0.9; // déformation vers l'est
        const dy = (fbm(x / 90 + k * 3.7 + 50, y / 90 + k * 11.9, 2) - 0.5) * R * 0.9; // déformation vers le sud
        const ci = plusProche(mai, x + dx, y + dy, R * 1.25); // case vue à travers la déformation
        const ic = ci < 0 ? INCONNU : info(ci); // informations de la case
        r += ic.rvb[0]; g += ic.rvb[1]; b += ic.rvb[2]; vo += ic.voile; // cumule
        if (k === 0) tex = ic.tex; // la première sert pour la texture
      }
      r /= N; g /= N; b /= N; vo /= N; // moyenne
      const idx = j * nw + i; // position
      // Textures propres à chaque sol.
      let m = 1; // multiplicateur de luminosité
      if (rapide) { // pendant un geste : un seul bruit léger, pas de textures fines
        m = 0.85 + 0.2 * fbm(x / 160, y / 160, 1);
        const ia = j * nw + i; couleur[ia * 3] = r * m; couleur[ia * 3 + 1] = g * m; couleur[ia * 3 + 2] = b * m; voileT[ia] = vo; hauteur[ia] = 0; connu[ia] = 0; continue;
      }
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
      const a = altitudeLissee(x, y, R, mai, alts); // relief lissé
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
