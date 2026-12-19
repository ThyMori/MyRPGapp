// Feuilles de brouillon posées sur la table : une page où l'on écrit (texte) et dessine (tracés vectoriels). Pur, sans DOM, sérialisable : séparé de l'affichage (futur multi-joueurs).
import { COORD_MAX } from './vue'; // limite des coordonnées du canevas
import { OBJETS_MAX } from './objets'; // plafond d'objets
import { borne, fini } from './fiches'; // bornes et nombres sûrs

export const FEUILLE_L = 800; // largeur de la page en portrait (unités de la page)
export const FEUILLE_H = 1131; // hauteur de la page en portrait (rapport d'une feuille A4)
export const NB_ENCRES = 4; // nombre de couleurs d'encre (indices 0 à 3, les teintes sont dans tokens.css)
export const EPAISSEURS: readonly number[] = [2, 5]; // épaisseurs de trait proposées (unités de la page)
export const TRAITS_MAX = 2000; // plafond de tracés par feuille
export const POINTS_MAX = 4000; // plafond de points par tracé
export const TEXTES_MAX = 200; // plafond de textes par feuille
export const TEXTE_MAX = 2000; // longueur maximale d'un texte
export const TAILLES_TEXTE: readonly number[] = [28, 40]; // tailles de texte proposées
export const PAS_POINT = 0.8; // un point plus près que cela du précédent est ignoré
export const RAYON_GOMME = 10; // rayon de la gomme (unités de la page)
export const ECHELLE_MIN = 0.15; // plus petite taille affichée
export const ECHELLE_MAX = 4; // plus grande taille affichée
export const CARREAU = 30.5; // côté d'un grand carreau Seyès (unités de la page, 8 mm)
export const MARGE_X = 90; // position de la marge rouge
export const TROUS_Y: readonly number[] = [108, 413, 717, 1022]; // hauteur des quatre perforations du classeur

// Un tracé vectoriel : suite de points aplatie [x0, y0, x1, y1, …] en unités de la page.
export interface Trait {
  id: string; // identifiant du tracé
  encre: number; // couleur d'encre (0 à NB_ENCRES - 1)
  largeur: number; // épaisseur (unités de la page)
  pts: number[]; // points aplatis
}

// Un texte (police manuscrite), (x, y) = coin haut gauche en unités de la page.
export interface TexteFeuille {
  id: string; // identifiant du texte
  x: number; // position horizontale
  y: number; // position verticale
  texte: string; // le contenu
  taille: number; // taille de police
  encre: number; // couleur d'encre
}

// Une feuille posée. (x, y) = coin haut gauche de ce qu'on voit (la feuille tournée), `rot` = quarts de tour dans le sens des aiguilles (0 portrait, 1 paysage…).
export interface ObjetFeuille {
  id: string; // identifiant de l'objet
  type: 'feuille'; // genre d'objet
  x: number; // position horizontale (canevas)
  y: number; // position verticale (canevas)
  rot: number; // 0 à 3 quarts de tour
  echelle: number; // taille affichée : unités du canevas par unité de la page (1 = taille de base)
  z: number; // ordre d'empilement
  traits: Trait[]; // tracés vectoriels
  textes: TexteFeuille[]; // textes
}

// Dimensions de la feuille vue sur la table : portrait ou paysage selon la rotation.
export function dimensions(rot: number, echelle = 1): { w: number; h: number } {
  const e = borne(fini(echelle, 1), ECHELLE_MIN, ECHELLE_MAX); // échelle sûre
  return rot % 2 === 0 ? { w: FEUILLE_L * e, h: FEUILLE_H * e } : { w: FEUILLE_H * e, h: FEUILLE_L * e }; // les quarts de tour impairs échangent largeur et hauteur
}

// Transformation CSS (origine en haut gauche) qui place la page de base (portrait) dans son cadre tourné.
export function transformation(rot: number, echelle = 1): string {
  const r = ((Math.round(rot) % 4) + 4) % 4; // 0 à 3
  const e = borne(fini(echelle, 1), ECHELLE_MIN, ECHELLE_MAX); const sc = ` scale(${e})`; // mise à l'échelle (appliquée d'abord)
  if (r === 1) return `translate(${FEUILLE_H * e}px, 0) rotate(90deg)${sc}`; // paysage, tournée vers la droite
  if (r === 2) return `translate(${FEUILLE_L * e}px, ${FEUILLE_H * e}px) rotate(180deg)${sc}`; // à l'envers
  if (r === 3) return `translate(0, ${FEUILLE_L * e}px) rotate(270deg)${sc}`; // paysage, tournée vers la gauche
  return `scale(${e})`; // portrait
}

// Point vu dans le cadre de la feuille (u, v, depuis son coin haut gauche, en unités du canevas) → point de la page de base.
export function versPage(rot: number, u0: number, v0: number, echelle = 1): { x: number; y: number } {
  const e = borne(fini(echelle, 1), ECHELLE_MIN, ECHELLE_MAX); const u = u0 / e, v = v0 / e; // ramené à la taille de base
  const r = ((Math.round(rot) % 4) + 4) % 4; // 0 à 3
  if (r === 1) return { x: v, y: FEUILLE_H - u }; // inverse du quart de tour à droite
  if (r === 2) return { x: FEUILLE_L - u, y: FEUILLE_H - v }; // inverse du demi-tour
  if (r === 3) return { x: FEUILLE_L - v, y: u }; // inverse du quart de tour à gauche
  return { x: u, y: v }; // portrait
}

// Point du canevas (cx, cy) → point de la page de base d'une feuille posée.
export function pageDepuisCanevas(o: { x: number; y: number; rot: number; echelle?: number }, cx: number, cy: number): { x: number; y: number } {
  return versPage(o.rot, cx - o.x, cy - o.y, o.echelle ?? 1); // dans le cadre, puis dans la page
}

// Échelle de départ : la feuille occupe au plus 40 % de la largeur et 65 % de la hauteur de ce qu'on voit (unités du canevas).
export function echelleDepart(largeurVue: number, hauteurVue: number): number {
  const l = Number.isFinite(largeurVue) && largeurVue > 0 ? largeurVue : 1000; const h = Number.isFinite(hauteurVue) && hauteurVue > 0 ? hauteurVue : 700; // vue sûre
  return borne(Math.min((0.4 * l) / FEUILLE_L, (0.65 * h) / FEUILLE_H), ECHELLE_MIN, ECHELLE_MAX);
}

// Pose une feuille vierge, en portrait, centrée sur le point donné, devant les autres (zMax : plus haut z de la table).
export function poserFeuille(feuilles: readonly ObjetFeuille[], id: string, centre: { x: number; y: number }, zMax: number, echelle = 1): ObjetFeuille[] {
  if (feuilles.length >= OBJETS_MAX) return [...feuilles]; // plafond
  const e = borne(fini(echelle, 1), ECHELLE_MIN, ECHELLE_MAX); const d = dimensions(0, e); // taille affichée
  const o: ObjetFeuille = { id, type: 'feuille', x: borne(centre.x - d.w / 2, -COORD_MAX, COORD_MAX), y: borne(centre.y - d.h / 2, -COORD_MAX, COORD_MAX), rot: 0, echelle: e, z: zMax + 1, traits: [], textes: [] }; // la feuille
  return [...feuilles, o]; // ajoutée
}

// Tourne la feuille d'un quart de tour autour de son centre (sens : 1 = vers la droite, -1 = vers la gauche).
export function tourner(o: ObjetFeuille, sens: 1 | -1): ObjetFeuille {
  const a = dimensions(o.rot, o.echelle); const rot = (((o.rot + sens) % 4) + 4) % 4; const b = dimensions(rot, o.echelle); // avant et après
  return { ...o, rot, x: borne(o.x + (a.w - b.w) / 2, -COORD_MAX, COORD_MAX), y: borne(o.y + (a.h - b.h) / 2, -COORD_MAX, COORD_MAX) }; // le centre ne bouge pas
}

// Agrandit ou réduit la feuille d'un facteur, autour de son centre.
export function echeller(o: ObjetFeuille, facteur: number): ObjetFeuille {
  const e = borne(o.echelle * (Number.isFinite(facteur) && facteur > 0 ? facteur : 1), ECHELLE_MIN, ECHELLE_MAX); // nouvelle échelle
  const a = dimensions(o.rot, o.echelle), b = dimensions(o.rot, e); // avant et après
  return { ...o, echelle: e, x: borne(o.x + (a.w - b.w) / 2, -COORD_MAX, COORD_MAX), y: borne(o.y + (a.h - b.h) / 2, -COORD_MAX, COORD_MAX) }; // le centre ne bouge pas
}

// Contour de la page « arrachée d'un classeur » (chemin SVG en unités de la page) : bord gauche déchiqueté, avec une déchirure autour de chaque perforation. Toujours le même.
export function contourDechire(): string {
  let a = 12345; const alea = (): number => { a = (a * 1664525 + 1013904223) % 4294967296; return a / 4294967296; }; // petit hasard répétable
  const pts: string[] = [`M0 0`, `L${FEUILLE_L} 0`, `L${FEUILLE_L} ${FEUILLE_H}`, `L0 ${FEUILLE_H}`]; // haut, droite, bas
  const f = (n: number): string => String(Math.round(n * 10) / 10);
  for (let y = FEUILLE_H; y > 0;) { // on remonte le long du bord gauche
    const trou = TROUS_Y.find((t) => y <= t + 26 && y > t - 26); // dans une perforation ?
    if (trou !== undefined) { // déchirure : une encoche arrondie et irrégulière
      for (let k = 0; k <= 10; k++) { const ang = Math.PI * (1 - k / 10); const yy = trou + 26 * Math.cos(ang) * -1; const r = 26 + (alea() - 0.5) * 8; pts.push(`L${f(Math.max(0, Math.sin(ang) * r * 1.1 - 8 + alea() * 4))} ${f(Math.min(FEUILLE_H, Math.max(0, yy)))}`); }
      y = trou - 26 - 1; continue;
    }
    pts.push(`L${f(2 + alea() * 9)} ${f(y)}`); y -= 6 + alea() * 8; // petites dents
  }
  pts.push('L0 0', 'Z'); return pts.join('');
}

// Ajoute un point à un tracé en cours (ignoré s'il est trop près du précédent ou si le plafond est atteint).
export function ajouterPoint(pts: readonly number[], x: number, y: number): number[] {
  if (!Number.isFinite(x) || !Number.isFinite(y) || pts.length >= POINTS_MAX * 2) return [...pts]; // refusé
  const n = pts.length; // nombre de valeurs
  if (n >= 2 && Math.hypot(x - (pts[n - 2] ?? 0), y - (pts[n - 1] ?? 0)) < PAS_POINT) return [...pts]; // trop proche
  return [...pts, Math.round(x * 10) / 10, Math.round(y * 10) / 10]; // arrondi au dixième
}

// Longueur d'un tracé.
export function longueur(pts: readonly number[]): number {
  let l = 0; // total
  for (let i = 2; i + 1 < pts.length; i += 2) l += Math.hypot((pts[i] ?? 0) - (pts[i - 2] ?? 0), (pts[i + 1] ?? 0) - (pts[i - 1] ?? 0)); // segment par segment
  return l;
}

// Chemin SVG lissé d'un tracé (courbes passant par les milieux des segments). Un tracé d'un seul point donne un point rond.
export function cheminTrait(pts: readonly number[]): string {
  const n = Math.floor(pts.length / 2); // nombre de points
  if (n === 0) return ''; // rien
  const p = (i: number): [number, number] => [pts[2 * i] ?? 0, pts[2 * i + 1] ?? 0]; // point numéro i
  const f = (a: number): string => String(Math.round(a * 10) / 10); // nombre court
  const [x0, y0] = p(0); // départ
  if (n === 1) return `M${f(x0)} ${f(y0)}l0.01 0`; // un point : trait minuscule (bout rond)
  let d = `M${f(x0)} ${f(y0)}`; // départ
  for (let i = 1; i < n - 1; i++) { const [x, y] = p(i); const [x1, y1] = p(i + 1); d += `Q${f(x)} ${f(y)} ${f((x + x1) / 2)} ${f((y + y1) / 2)}`; } // courbes vers les milieux
  const [xe, ye] = p(n - 1); // dernier point
  return d + `L${f(xe)} ${f(ye)}`; // fin droite
}

// Distance d'un point à un segment.
function distSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay; const l2 = dx * dx + dy * dy; // longueur au carré
  const t = l2 === 0 ? 0 : borne(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1); // projection bornée
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy)); // distance au point le plus proche
}

// Le tracé passe-t-il à moins de `rayon` du point (x, y) ? (la demi-épaisseur du trait compte)
export function traitTouche(t: Trait, x: number, y: number, rayon = RAYON_GOMME): boolean {
  const r = rayon + t.largeur / 2; // marge
  if (t.pts.length === 2) return Math.hypot(x - (t.pts[0] ?? 0), y - (t.pts[1] ?? 0)) <= r; // un seul point
  for (let i = 2; i + 1 < t.pts.length; i += 2) if (distSegment(x, y, t.pts[i - 2] ?? 0, t.pts[i - 1] ?? 0, t.pts[i] ?? 0, t.pts[i + 1] ?? 0) <= r) return true; // un segment assez près
  return false;
}

// Retire les tracés touchés par la gomme (rend la même liste si rien n'est touché).
export function gommer(traits: readonly Trait[], x: number, y: number, rayon = RAYON_GOMME): Trait[] {
  const reste = traits.filter((t) => !traitTouche(t, x, y, rayon)); // ceux qui échappent à la gomme
  return reste.length === traits.length ? (traits as Trait[]) : reste; // inchangé ou allégé
}

// Remplace un objet (par son identifiant).
export function majFeuille(feuilles: readonly ObjetFeuille[], n: ObjetFeuille): ObjetFeuille[] {
  return feuilles.map((o) => (o.id === n.id ? n : o)); // seul celui-là change
}

// Vide la feuille (tracés et textes).
export function vider(o: ObjetFeuille): ObjetFeuille {
  return { ...o, traits: [], textes: [] }; // page blanche
}

// Plus petit et plus grand z (pour passer devant ou derrière).
export function ordreFeuille(feuilles: readonly ObjetFeuille[], id: string, z: number): ObjetFeuille[] {
  return feuilles.map((o) => (o.id === id ? { ...o, z } : o)); // nouveau z
}

// Rectangle d'une feuille sur le canevas.
export function rectFeuille(o: { x: number; y: number; rot: number; echelle?: number }): { x: number; y: number; w: number; h: number } {
  const d = dimensions(o.rot, o.echelle ?? 1); return { x: o.x, y: o.y, w: d.w, h: d.h };
}

// Nettoie un tracé lu du stockage (null s'il est inutilisable).
function nettoyerTrait(brut: unknown, vus: Set<string>): Trait | null {
  if (typeof brut !== 'object' || brut === null) return null;
  const o = brut as Record<string, unknown>;
  if (typeof o.id !== 'string' || o.id === '' || vus.has(o.id) || !Array.isArray(o.pts)) return null; // identifiant invalide ou sans points
  const pts: number[] = []; // points sûrs, par paires
  for (const v of o.pts.slice(0, POINTS_MAX * 2)) pts.push(borne(fini(v, 0), -COORD_MAX, COORD_MAX)); // nombres bornés
  if (pts.length % 2 === 1) pts.pop(); // pas de point à moitié
  if (pts.length === 0) return null; // vide
  vus.add(o.id);
  return { id: o.id, encre: Math.round(borne(fini(o.encre, 0), 0, NB_ENCRES - 1)), largeur: borne(fini(o.largeur, EPAISSEURS[0] ?? 2), 0.5, 40), pts };
}

// Nettoie un texte lu du stockage.
function nettoyerTexte(brut: unknown, vus: Set<string>): TexteFeuille | null {
  if (typeof brut !== 'object' || brut === null) return null;
  const o = brut as Record<string, unknown>;
  if (typeof o.id !== 'string' || o.id === '' || vus.has(o.id) || typeof o.texte !== 'string') return null;
  vus.add(o.id);
  return { id: o.id, x: borne(fini(o.x, 0), -COORD_MAX, COORD_MAX), y: borne(fini(o.y, 0), -COORD_MAX, COORD_MAX), texte: o.texte.slice(0, TEXTE_MAX), taille: borne(fini(o.taille, 28), 8, 200), encre: Math.round(borne(fini(o.encre, 0), 0, NB_ENCRES - 1)) };
}

// Nettoie la liste lue du stockage : jamais d'erreur, seules les feuilles valides restent.
export function nettoyerFeuilles(brut: unknown): ObjetFeuille[] {
  if (!Array.isArray(brut)) return []; // rien d'exploitable
  const vus = new Set<string>(); const res: ObjetFeuille[] = [];
  for (const x of brut.slice(0, OBJETS_MAX)) {
    if (typeof x !== 'object' || x === null) continue;
    const o = x as Record<string, unknown>;
    if (o.type !== 'feuille' || typeof o.id !== 'string' || o.id === '' || vus.has(o.id)) continue; // type inconnu ou identifiant invalide
    vus.add(o.id);
    const vt = new Set<string>(); const vx = new Set<string>(); // identifiants pris dans la feuille
    const traits = (Array.isArray(o.traits) ? o.traits : []).slice(0, TRAITS_MAX).map((t) => nettoyerTrait(t, vt)).filter((t): t is Trait => t !== null);
    const textes = (Array.isArray(o.textes) ? o.textes : []).slice(0, TEXTES_MAX).map((t) => nettoyerTexte(t, vx)).filter((t): t is TexteFeuille => t !== null);
    res.push({ id: o.id, type: 'feuille', x: borne(fini(o.x, 0), -COORD_MAX, COORD_MAX), y: borne(fini(o.y, 0), -COORD_MAX, COORD_MAX), rot: ((Math.round(fini(o.rot, 0)) % 4) + 4) % 4, echelle: borne(fini(o.echelle, 1), ECHELLE_MIN, ECHELLE_MAX), z: borne(fini(o.z, 0), -1_000_000, 1_000_000), traits, textes });
  }
  return res;
}
