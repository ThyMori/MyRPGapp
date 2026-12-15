// Figures des dés dans la fenêtre « Quels dés lancer ? » : un petit dessin par type de dé (SVG, couleurs du thème).
import { glyphSvg } from '../dice3d/glyphs'; // œil et rune dessinés par l'app
import type { TypeDe } from '../table/des'; // types de dés

const NS = 'http://www.w3.org/2000/svg'; // espace de noms SVG

// Contour de chaque dé dans un cadre de 48 × 48 (points d'un polygone, ou null pour un cercle / carré arrondi).
const CONTOURS: Record<TypeDe, string | null> = {
  d2: null, // cercle (une pièce)
  d4: '24,5 44,41 4,41', // triangle
  d6: null, // carré arrondi
  d6s: null, // carré arrondi
  d8: '24,3 43,24 24,45 5,24', // losange
  d10: '24,3 42,19 36,43 12,43 6,19', // cerf-volant
  d12: '24,3 44,18 36,43 12,43 4,18', // pentagone
  d12t: '24,3 44,18 36,43 12,43 4,18', // pentagone
  d20: '24,3 42,13 42,35 24,45 6,35 6,13', // hexagone
  d100: '24,3 42,19 36,43 12,43 6,19', // cerf-volant (deux d10 : dizaines et unités)
};

// Texte écrit au centre de chaque dé.
const CHIFFRE: Record<TypeDe, string> = { d2: '2', d4: '4', d6: '6', d6s: '6', d8: '8', d10: '10', d12: '12', d12t: '', d20: '20', d100: '00' };

// Fabrique la figure d'un type de dé.
export function figureDe(t: TypeDe): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg'); // élément <svg>
  svg.setAttribute('viewBox', '0 0 48 48'); // cadre
  svg.setAttribute('class', 'des-figure'); // classe CSS
  svg.setAttribute('aria-hidden', 'true'); // le libellé du bouton porte le sens
  const contour = CONTOURS[t]; // points du polygone
  let forme: SVGElement; // forme du dé
  if (contour) { forme = document.createElementNS(NS, 'polygon'); forme.setAttribute('points', contour); forme.setAttribute('stroke-linejoin', 'round'); } // polygone
  else if (t === 'd2') { forme = document.createElementNS(NS, 'circle'); forme.setAttribute('cx', '24'); forme.setAttribute('cy', '24'); forme.setAttribute('r', '19'); } // pièce
  else { forme = document.createElementNS(NS, 'rect'); forme.setAttribute('x', '6'); forme.setAttribute('y', '6'); forme.setAttribute('width', '36'); forme.setAttribute('height', '36'); forme.setAttribute('rx', '7'); } // carré arrondi
  forme.setAttribute('class', 'des-contour'); // style
  svg.append(forme); // ajoute
  if (t === 'd12t') { // l'Œil de Sauron au centre
    const oeil = glyphSvg('eye', 'des-glyphe'); // symbole
    oeil.setAttribute('x', '12'); oeil.setAttribute('y', '12'); oeil.setAttribute('width', '24'); oeil.setAttribute('height', '24'); // placé au centre
    svg.append(oeil);
    return svg;
  }
  const texte = document.createElementNS(NS, 'text'); // chiffre
  texte.setAttribute('x', '24'); texte.setAttribute('y', t === 'd4' ? '35' : '30'); // position (le triangle est plus bas)
  texte.setAttribute('text-anchor', 'middle'); // centré
  texte.setAttribute('class', 'des-chiffre'); // style
  texte.textContent = CHIFFRE[t]; // texte fixe (jamais du texte de l'utilisateur)
  svg.append(texte);
  if (t === 'd6s') { // petit symbole de réussite sur le 6
    const rune = glyphSvg('rune', 'des-glyphe'); // tau
    rune.setAttribute('x', '29'); rune.setAttribute('y', '7'); rune.setAttribute('width', '11'); rune.setAttribute('height', '11'); // coin en haut à droite
    svg.append(rune);
  }
  return svg;
}
