// Grille d'hexagones d'une carte : réglage, nettoyage, tracé. Pur, sans DOM, sérialisable. Tout est RELATIF à la largeur de la carte.

export const ORIENTATIONS = ['ns', 'eo'] as const; // les deux orientations
export type Orientation = (typeof ORIENTATIONS)[number]; // « ns » = côtés plats au nord et au sud (hexagone « côté plat en haut »), « eo » = côtés plats à l'est et à l'ouest (pointe en haut)
export const UNITES = ['m', 'km', 'mi'] as const; // unités de l'échelle
export type Unite = (typeof UNITES)[number]; // l'une des trois

export const TAILLE_MIN = 0.004; // distance entre deux centres, en fraction de la largeur de la carte (0,4 % : les hexagones restent dessinables grâce au plafond MAX_HEXAGONES)
export const TAILLE_MAX = 0.5; // plus grand : deux hexagones sur la carte
export const ECHELLE_MIN = 0.001; // valeur d'échelle minimale
export const ECHELLE_MAX = 1_000_000; // valeur d'échelle maximale
export const EPAISSEUR_MIN = 0.5; // épaisseur de trait (pixels d'écran)
export const EPAISSEUR_MAX = 6; // idem, maximale
export const MAX_HEXAGONES = 6000; // plafond de dessin (au-delà, la grille est agrandie)
export const COULEUR_DEFAUT = '#ffffff'; // trait blanc

// Réglage de la grille d'une carte.
export interface GrilleCarte {
  actif: boolean; // vrai : la grille est dessinée
  orientation: Orientation; // N/S ou E/O
  taille: number; // distance entre les centres de deux hexagones voisins, en fraction de la largeur de la carte
  echelle: number; // cette même distance, dans `unite` : « 1 hexagone = echelle unite »
  unite: Unite; // m, km ou mi
  dx: number; // décalage horizontal, 0 à 1 (fraction de la période du motif)
  dy: number; // décalage vertical, 0 à 1
  couleur: string; // couleur du trait, « #rrggbb »
  opacite: number; // 0,05 à 1
  epaisseur: number; // épaisseur du trait en pixels d'écran
}

// Borne un nombre dans [min, max] (repli si ce n'est pas un nombre).
function borne(n: unknown, min: number, max: number, repli: number): number {
  return typeof n === 'number' && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : repli; // nombre sûr
}

// Ramène un décalage dans [0, 1[ en bouclant (le motif se répète : -0,1 = 0,9). Absurde : 0.
export function cycle(n: unknown): number {
  if (typeof n !== 'number' || !Number.isFinite(n)) return 0; // pas un nombre
  const m = ((n % 1) + 1) % 1; // modulo positif
  const r = Math.round(m * 1e6) / 1e6; // propre (évite 0,9999999)
  return r >= 1 ? 0 : r; // 1 = 0 (le motif boucle)
}

// Une grille de départ (éteinte) : côtés plats N/S, un hexagone = un dixième de la carte, 10 km.
export function grilleDefaut(): GrilleCarte {
  return { actif: false, orientation: 'ns', taille: 0.1, echelle: 10, unite: 'km', dx: 0, dy: 0, couleur: COULEUR_DEFAUT, opacite: 0.6, epaisseur: 1.5 }; // réglage neutre
}

// Remet une grille lue (stockage, fichier) en ordre ; les champs absents ou absurdes reprennent leur valeur de départ.
export function nettoyerGrille(brut: unknown): GrilleCarte {
  const d = grilleDefaut(); // valeurs de repli
  if (typeof brut !== 'object' || brut === null || Array.isArray(brut)) return d; // abîmée : neutre
  const g = brut as Record<string, unknown>; // lecture champ par champ
  return {
    actif: g.actif === true, // allumée seulement si c'est écrit
    orientation: ORIENTATIONS.includes(g.orientation as Orientation) ? (g.orientation as Orientation) : d.orientation, // connue
    taille: borne(g.taille, TAILLE_MIN, TAILLE_MAX, d.taille), // taille
    echelle: borne(g.echelle, ECHELLE_MIN, ECHELLE_MAX, d.echelle), // échelle
    unite: UNITES.includes(g.unite as Unite) ? (g.unite as Unite) : d.unite, // unité connue
    dx: cycle(g.dx), // décalage (cyclique)
    dy: cycle(g.dy), // décalage (cyclique)
    couleur: typeof g.couleur === 'string' && /^#[0-9a-fA-F]{6}$/.test(g.couleur) ? g.couleur.toLowerCase() : d.couleur, // forme stricte
    opacite: borne(g.opacite, 0.05, 1, d.opacite), // opacité
    epaisseur: borne(g.epaisseur, EPAISSEUR_MIN, EPAISSEUR_MAX, d.epaisseur), // épaisseur
  };
}

// Change quelques champs d'une grille (le reste est gardé) et remet le tout en ordre.
export function modifierGrille(g: GrilleCarte, ch: Partial<GrilleCarte>): GrilleCarte {
  return nettoyerGrille({ ...g, ...ch }); // fusion puis nettoyage
}

// Le nom complet d'une unité.
export function uniteTexte(u: Unite): string {
  return u === 'm' ? 'm' : u === 'km' ? 'km' : 'mi'; // symbole affiché
}

// Nombre lisible (4 chiffres significatifs au plus).
function nombre(n: number): string {
  return String(Number(n.toPrecision(4))).replace('.', ','); // virgule française
}

// Texte de l'échelle : « 1 hexagone = 10 km ».
export function echelleTexte(g: GrilleCarte): string {
  return `1 hexagone = ${nombre(g.echelle)} ${uniteTexte(g.unite)}`; // phrase
}

// Largeur de toute la carte, d'après l'échelle (largeur / distance entre deux centres × échelle).
export function largeurCarte(g: GrilleCarte): string {
  return `${nombre(g.echelle / g.taille)} ${uniteTexte(g.unite)}`; // valeur et unité
}

// Tracé SVG de tous les hexagones qui touchent la carte, en unités de largeur de carte (largeur 1, hauteur 1 / ratio).
export function cheminHexagones(ratio: number, g: GrilleCarte): string {
  const r = Number.isFinite(ratio) && ratio > 0 ? ratio : 1; // ratio sûr
  const hauteur = 1 / r; // hauteur de la carte
  const t = Math.max(g.taille, Math.sqrt(hauteur / (MAX_HEXAGONES * (Math.sqrt(3) / 2)))); // taille agrandie si trop d'hexagones
  const R = t / Math.sqrt(3); // rayon : centre → sommet
  const plat = g.orientation === 'ns'; // côté plat en haut ?
  const pasX = plat ? 1.5 * R : t; // écart entre deux colonnes (plat) ou deux centres d'une rangée (pointe)
  const pasY = plat ? t : 1.5 * R; // écart entre deux rangées
  const periodeX = plat ? 3 * R : t; // période horizontale du motif
  const periodeY = plat ? t : 3 * R; // période verticale du motif
  const ox = g.dx * periodeX - periodeX; // origine décalée (à gauche de la carte)
  const oy = g.dy * periodeY - periodeY; // idem en haut
  const angle0 = plat ? 0 : Math.PI / 6; // premier sommet
  let d = ''; // tracé
  const nc = Math.ceil((1 - ox) / pasX) + 1; // colonnes à parcourir
  const nr = Math.ceil((hauteur - oy) / pasY) + 1; // rangées à parcourir
  for (let rg = 0; rg <= nr; rg++) {
    for (let c = 0; c <= nc; c++) {
      const cx = ox + c * pasX + (!plat && rg % 2 === 1 ? t / 2 : 0); // centre : rangées impaires décalées (pointe en haut)
      const cy = oy + rg * pasY + (plat && c % 2 === 1 ? t / 2 : 0); // centre : colonnes impaires décalées (côté plat)
      if (cx < -R || cx > 1 + R || cy < -R || cy > hauteur + R) continue; // hors de la carte
      for (let k = 0; k < 6; k++) {
        const a = angle0 + (k * Math.PI) / 3; // angle du sommet
        d += `${k === 0 ? 'M' : 'L'}${(cx + R * Math.cos(a)).toFixed(5)} ${(cy + R * Math.sin(a)).toFixed(5)}`; // sommet
      }
      d += 'Z'; // referme
    }
  }
  return d; // tracé complet
}

// Périodes du motif (largeur et hauteur d'un motif qui se répète), en largeurs de carte.
export function periodes(g: GrilleCarte): { px: number; py: number } {
  const R = g.taille / Math.sqrt(3); // rayon d'un hexagone
  return g.orientation === 'ns' ? { px: 3 * R, py: g.taille } : { px: g.taille, py: 3 * R }; // selon l'orientation
}

// Fait glisser la grille de (ex, ey) largeurs de carte (la grille suit le doigt).
export function glisserGrille(g: GrilleCarte, ex: number, ey: number): GrilleCarte {
  const { px, py } = periodes(g); // périodes
  return modifierGrille(g, { dx: g.dx + ex / px, dy: g.dy + ey / py }); // décalages cycliques
}

// Change la taille d'un facteur en gardant fixe le point (cx, cy) (en largeurs de carte) : le hexagone sous le doigt ne bouge pas.
export function redimensionnerGrille(g: GrilleCarte, facteur: number, cx: number, cy: number): GrilleCarte {
  if (!Number.isFinite(facteur) || facteur <= 0) return g; // absurde
  const n = modifierGrille(g, { taille: g.taille * facteur }); // nouvelle taille (bornée) ; l'échelle ne change pas : un hexagone vaut toujours autant
  const a = periodes(g); // anciennes périodes
  const b = periodes(n); // nouvelles périodes
  const u = (cx - (g.dx * a.px - a.px)) / a.px; // position du point dans le motif (en périodes)
  const v = (cy - (g.dy * a.py - a.py)) / a.py; // idem en hauteur
  const ox = cx - u * b.px; // nouvelle origine
  const oy = cy - v * b.py; // idem
  return modifierGrille(n, { dx: (ox + b.px) / b.px, dy: (oy + b.py) / b.py }); // décalages recalculés
}
