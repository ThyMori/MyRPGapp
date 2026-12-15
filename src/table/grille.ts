// Grille d'hexagones et échelle d'une carte : réglage, nettoyage, tracé. Fonctions pures (sans DOM), testées.
import { ORIENTATIONS, type Grille, type ObjetTable, type Orientation } from './model'; // modèle

export const TAILLE_GRILLE_MIN = 0.025; // plus petit : trop d'hexagones à dessiner
export const TAILLE_GRILLE_MAX = 0.5; // plus grand : deux hexagones sur la carte
export const KM_MIN = 0.001; // un mètre
export const KM_MAX = 100000; // plus que la Terre
export const MAX_HEXAGONES = 6000; // plafond de dessin (au-delà, la grille est agrandie)

// Borne un nombre dans [min, max] (repli si ce n'est pas un nombre).
function borne(n: unknown, min: number, max: number, repli: number): number {
  return typeof n === 'number' && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : repli; // nombre sûr
}

// Une grille de départ : côté plat en haut (le choix conseillé), un hexagone = un dixième de la carte, 10 km.
export function grilleDefaut(): Grille {
  return { actif: true, orientation: 'plat', taille: 0.1, km: 10, dx: 0, dy: 0 }; // réglage neutre
}

// Remet une grille lue (stockage, fichier) en ordre.
export function sanitizeGrille(raw: unknown): Grille {
  const d = grilleDefaut(); // valeurs de repli
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { ...d, actif: false }; // abîmée : éteinte
  const g = raw as Record<string, unknown>; // grille lue
  return {
    actif: g.actif === true, // allumée seulement si c'est écrit
    orientation: ORIENTATIONS.includes(g.orientation as Orientation) ? (g.orientation as Orientation) : d.orientation, // orientation connue
    taille: borne(g.taille, TAILLE_GRILLE_MIN, TAILLE_GRILLE_MAX, d.taille), // taille
    km: borne(g.km, KM_MIN, KM_MAX, d.km), // échelle
    dx: borne(g.dx, 0, 1, 0), // décalage
    dy: borne(g.dy, 0, 1, 0), // décalage
  };
}

// Change la grille de la carte `id` (la crée au besoin) ; les champs absents restent.
export function reglerGrille(objets: ObjetTable[], id: string, ch: Partial<Grille>): ObjetTable[] {
  return objets.map((o) => (o.id === id && o.type === 'carte' ? { ...o, grille: sanitizeGrille({ ...(o.grille ?? grilleDefaut()), ...ch }) } : o)); // carte mise à jour
}

// Largeur de la carte en kilomètres, d'après l'échelle (largeur / distance entre deux centres × km).
export function largeurKm(g: Grille): number {
  return g.km / g.taille; // km sur toute la largeur
}

// Texte de l'échelle : « 1 hexagone = 6 km » (les petites valeurs en mètres).
export function echelleTexte(g: Grille): string {
  const km = g.km < 1 ? `${Math.round(g.km * 1000)} m` : `${Number(g.km.toPrecision(4))} km`; // distance lisible
  return `1 hexagone = ${km}`; // phrase
}

// Tracé SVG de tous les hexagones qui touchent la carte, en unités de largeur de carte (largeur 1, hauteur 1 / ratio).
export function cheminHexagones(ratio: number, g: Grille): string {
  const hauteur = 1 / ratio; // hauteur de la carte
  const t = Math.max(g.taille, Math.sqrt(hauteur / (MAX_HEXAGONES * (Math.sqrt(3) / 2)))); // taille agrandie si trop d'hexagones
  const R = t / Math.sqrt(3); // rayon : centre → sommet
  const plat = g.orientation === 'plat'; // côté plat en haut ?
  const pasX = plat ? 1.5 * R : t; // écart entre deux colonnes (plat) ou deux centres d'une rangée (sommet)
  const pasY = plat ? t : 1.5 * R; // écart entre deux rangées
  const periodeX = plat ? 3 * R : t; // période horizontale du motif
  const periodeY = plat ? t : 3 * R; // période verticale du motif
  const ox = g.dx * periodeX - periodeX; // origine décalée (à gauche de la carte)
  const oy = g.dy * periodeY - periodeY; // idem en haut
  const angle0 = plat ? 0 : Math.PI / 6; // premier sommet
  let d = ''; // tracé
  const nc = Math.ceil((1 - ox) / pasX) + 1; // colonnes à parcourir
  const nr = Math.ceil((hauteur - oy) / pasY) + 1; // rangées à parcourir
  for (let r = 0; r <= nr; r++) {
    for (let c = 0; c <= nc; c++) {
      const cx = ox + c * pasX + (!plat && r % 2 === 1 ? t / 2 : 0); // centre : rangées impaires décalées (sommet)
      const cy = oy + r * pasY + (plat && c % 2 === 1 ? t / 2 : 0); // centre : colonnes impaires décalées (plat)
      if (cx < -R || cx > 1 + R || cy < -R || cy > hauteur + R) continue; // hors de la carte
      for (let k = 0; k < 6; k++) {
        const a = angle0 + (k * Math.PI) / 3; // angle du sommet
        d += `${k === 0 ? 'M' : 'L'}${(cx + R * Math.cos(a)).toFixed(5)} ${(cy + R * Math.sin(a)).toFixed(5)}`; // sommet
      }
      d += 'Z'; // referme
    }
  }
  return d;
}
