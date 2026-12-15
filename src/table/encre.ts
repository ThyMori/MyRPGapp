// Encre vectorielle de la table : traits, lissage, gomme, annulation. Fonctions pures (sans DOM), testées dans encre.test.ts.
// Un trait = une suite de points x, y, x, y… ; le dessin (SVG) les lisse avec des courbes passant par les milieux des segments.
import { COORD_MAX, ENCRES, MAX_POINTS_ENCRE, MAX_POINTS_TRAIT, MAX_TRAITS, OUTILS_ENCRE, nouvelId, type CouleurEncre, type Ecriture, type ObjetTable, type OutilEncre, type Trait } from './model'; // modèle
import { zMax } from './objets'; // empilement

export const ECRITURE_W = 360; // largeur d'un bloc d'écriture neuf
export const ECRITURE_H = 280; // hauteur d'un bloc d'écriture neuf
export const LARGEURS = [1.6, 3, 6] as const; // épaisseurs proposées du stylo, en pixels (fin, moyen, gros)
export const FACTEUR_SURLIGNEUR = 5; // le surligneur est 5 fois plus large que le stylo choisi
export const ECHELLE_CARTE = 1000; // une carte compte 1000 unités de large pour l'encre
export const TOLERANCE_LISSAGE = 0.35; // écart toléré (en pixels) quand on allège un trait
export const PRESSION_NEUTRE = 50; // pression d'une souris ou d'un doigt

// Borne un nombre dans [min, max].
const borne = (n: number, min: number, max: number): number => Math.min(max, Math.max(min, n));

// Arrondit au dixième (les traits restent légers dans le stockage).
const dixieme = (n: number): number => Math.round(n * 10) / 10;

// Distance d'un point (px, py) au segment (ax, ay)-(bx, by).
export function distanceSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax; // direction du segment
  const dy = by - ay; // idem
  const l2 = dx * dx + dy * dy; // longueur au carré
  const t = l2 === 0 ? 0 : borne(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1); // position du point le plus proche
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy)); // distance
}

// Allège une suite de points (algorithme de Douglas-Peucker) : on garde les points qui s'écartent de plus de `tol` du tracé simplifié.
export function simplifier(p: number[], tol: number = TOLERANCE_LISSAGE): number[] {
  const n = Math.floor(p.length / 2); // nombre de points
  if (n <= 2) return p.slice(0, n * 2).map(dixieme); // rien à alléger (juste arrondi)
  const garde = new Array<boolean>(n).fill(false); // points conservés
  garde[0] = garde[n - 1] = true; // les extrémités restent
  const pile: Array<[number, number]> = [[0, n - 1]]; // tronçons à examiner
  while (pile.length) {
    const [a, b] = pile.pop()!; // un tronçon
    let pire = -1; // point le plus éloigné
    let dmax = tol; // plus grand écart
    for (let i = a + 1; i < b; i++) {
      const d = distanceSegment(p[i * 2], p[i * 2 + 1], p[a * 2], p[a * 2 + 1], p[b * 2], p[b * 2 + 1]); // écart
      if (d > dmax) { dmax = d; pire = i; } // plus loin que la tolérance
    }
    if (pire >= 0) { garde[pire] = true; pile.push([a, pire], [pire, b]); } // on coupe en deux
  }
  const res: number[] = []; // points gardés
  for (let i = 0; i < n; i++) if (garde[i]) res.push(dixieme(p[i * 2]), dixieme(p[i * 2 + 1])); // arrondis
  return res;
}

// Moyenne de pressions de stylet (0 à 1) en nombre de 0 à 100. Une pression nulle ou absente (souris) vaut la pression neutre.
export function pressionMoyenne(pressions: number[]): number {
  const utiles = pressions.filter((x) => Number.isFinite(x) && x > 0); // pressions réelles
  if (!utiles.length) return PRESSION_NEUTRE; // souris : neutre
  return Math.round(borne((utiles.reduce((s, x) => s + x, 0) / utiles.length) * 100, 1, 100)); // moyenne
}

// Largeur à dessiner pour un trait : le stylo grossit avec la pression (de 0,6 à 1,4 fois sa largeur de base), le surligneur est fixe.
export function largeurTrait(t: Trait): number {
  if (t.o === 'surligneur') return t.l; // largeur de base
  return dixieme(t.l * (0.6 + 0.8 * (t.k / 100))); // sensible à la pression
}

// Largeur de base (dans les unités de l'objet) pour un outil, une épaisseur (0 à 2) et l'échelle de l'objet (1 pour une feuille, 1000 / largeur pour une carte).
export function largeurDeBase(outil: OutilEncre, epaisseur: number, echelle: number = 1): number {
  const e = LARGEURS[Math.round(borne(epaisseur, 0, LARGEURS.length - 1))]; // épaisseur choisie
  return dixieme(e * (outil === 'surligneur' ? FACTEUR_SURLIGNEUR : 1) * echelle); // largeur
}

// Un trait neuf à partir des points relevés (allégés et arrondis). Null s'il n'y a aucun point.
export function nouveauTrait(outil: OutilEncre, couleur: CouleurEncre, l: number, k: number, points: number[], tol: number = TOLERANCE_LISSAGE): Trait | null {
  const nets = points.filter((x) => Number.isFinite(x)); // pas de valeur absurde
  if (nets.length < 2) return null; // aucun point
  const net = nets.slice(0, Math.min(nets.length, MAX_POINTS_TRAIT * 2) & ~1); // borne et paire de coordonnées
  let p = simplifier(net, tol); // allégé
  if (p.length === 2) p = [p[0], p[1], p[0], p[1]]; // un simple appui : un point (le dessin en fait un rond)
  return { o: outil, c: couleur, l, k: Math.round(borne(k, 1, 100)), p }; // trait prêt
}

// Chemin SVG lissé d'un trait : droites entre les milieux des segments, courbes de Bézier quadratiques dont les points de contrôle sont les points relevés.
export function cheminLisse(p: number[]): string {
  const n = Math.floor(p.length / 2); // nombre de points
  if (n === 0) return ''; // rien
  const f = (x: number): string => String(Math.round(x * 10) / 10); // nombre court
  if (n === 1 || (n === 2 && p[0] === p[2] && p[1] === p[3])) return `M${f(p[0])} ${f(p[1])}h0.01`; // point : un tout petit segment (le trait rond le fait voir)
  if (n === 2) return `M${f(p[0])} ${f(p[1])}L${f(p[2])} ${f(p[3])}`; // une droite
  let d = `M${f(p[0])} ${f(p[1])}`; // départ
  for (let i = 1; i < n - 1; i++) {
    const mx = (p[i * 2] + p[i * 2 + 2]) / 2; // milieu du segment suivant
    const my = (p[i * 2 + 1] + p[i * 2 + 3]) / 2; // idem
    d += `Q${f(p[i * 2])} ${f(p[i * 2 + 1])} ${f(mx)} ${f(my)}`; // courbe jusqu'au milieu
  }
  return `${d}L${f(p[n * 2 - 2])} ${f(p[n * 2 - 1])}`; // jusqu'au dernier point
}

// Nombre de points d'une liste de traits.
export function pointsTotal(traits: Trait[]): number {
  return traits.reduce((s, t) => s + Math.floor(t.p.length / 2), 0); // somme
}

// Ajoute un trait ; null si l'objet est plein (trop de traits ou de points).
export function ajouterTrait(traits: Trait[], t: Trait): Trait[] | null {
  if (traits.length >= MAX_TRAITS) return null; // trop de traits
  if (pointsTotal(traits) + Math.floor(t.p.length / 2) > MAX_POINTS_ENCRE) return null; // trop de points
  return [...traits, t]; // trait ajouté
}

// Retire les traits touchés par un disque de rayon `rayon` centré en (x, y). Rend la MÊME liste si rien n'est touché.
export function gommer(traits: Trait[], x: number, y: number, rayon: number): Trait[] {
  const reste = traits.filter((t) => {
    const n = Math.floor(t.p.length / 2); // points du trait
    const marge = rayon + largeurTrait(t) / 2; // le trait a une épaisseur
    if (n === 1) return Math.hypot(x - t.p[0], y - t.p[1]) > marge; // un seul point
    for (let i = 0; i < n - 1; i++) if (distanceSegment(x, y, t.p[i * 2], t.p[i * 2 + 1], t.p[i * 2 + 2], t.p[i * 2 + 3]) <= marge) return false; // touché
    return true; // épargné
  });
  return reste.length === traits.length ? traits : reste; // inchangée si rien
}

// Les traits d'un objet (liste vide pour un objet qui n'en porte pas).
export function traitsDe(o: ObjetTable | undefined): Trait[] {
  if (!o) return []; // inconnu
  if (o.type === 'ecriture') return o.traits; // bloc d'écriture
  if (o.type === 'carte') return o.encre ?? []; // encre sur une carte
  return []; // les autres n'ont pas d'encre
}

// Remplace les traits d'un objet (inchangé s'il ne peut pas en porter).
export function avecTraits(objets: ObjetTable[], id: string, traits: Trait[]): ObjetTable[] {
  return objets.map((o) => {
    if (o.id !== id) return o; // un autre
    if (o.type === 'ecriture') return { ...o, traits }; // bloc d'écriture
    if (o.type === 'carte') { const { encre: _ancienne, ...reste } = o; return traits.length ? { ...reste, encre: traits } : reste; } // carte : le champ disparaît quand il n'y a plus rien
    return o; // pas d'encre ici
  });
}

// Un bloc d'écriture neuf centré sur (cx, cy), posé au-dessus de tout.
export function creerEcriture(objets: ObjetTable[], cx: number, cy: number, id: string = nouvelId()): Ecriture {
  const ok = (n: number): number => Math.round(borne(n, -COORD_MAX, COORD_MAX)); // reste dans le canevas
  return { id, type: 'ecriture', x: ok(cx - ECRITURE_W / 2), y: ok(cy - ECRITURE_H / 2), w: ECRITURE_W, h: ECRITURE_H, z: zMax(objets) + 1, traits: [] }; // bloc prêt
}

// Remet une liste de traits lue du stockage ou d'un fichier en ordre (traits abîmés écartés, limites respectées).
export function sanitizeTraits(raw: unknown): Trait[] {
  if (!Array.isArray(raw)) return []; // pas une liste
  const res: Trait[] = []; // traits valides
  let points = 0; // points gardés
  for (const r of raw.slice(0, MAX_TRAITS)) {
    if (typeof r !== 'object' || r === null || Array.isArray(r)) continue; // abîmé
    const t = r as Record<string, unknown>; // trait lu
    if (!Array.isArray(t.p)) continue; // sans points
    const nets = t.p.filter((x): x is number => typeof x === 'number' && Number.isFinite(x)).map((x) => borne(x, -COORD_MAX, COORD_MAX)); // coordonnées valides
    const p = nets.slice(0, Math.min(nets.length, MAX_POINTS_TRAIT * 2) & ~1); // paires entières
    if (p.length < 2) continue; // aucun point
    if (points + p.length / 2 > MAX_POINTS_ENCRE) break; // objet plein
    points += p.length / 2; // compte
    res.push({
      o: OUTILS_ENCRE.includes(t.o as OutilEncre) ? (t.o as OutilEncre) : 'stylo', // outil connu
      c: ENCRES.includes(t.c as CouleurEncre) ? (t.c as CouleurEncre) : 'noir', // couleur connue
      l: typeof t.l === 'number' && Number.isFinite(t.l) ? borne(t.l, 0.1, 5000) : 3, // largeur
      k: typeof t.k === 'number' && Number.isFinite(t.k) ? Math.round(borne(t.k, 1, 100)) : PRESSION_NEUTRE, // pression
      p, // points
    });
  }
  return res;
}
