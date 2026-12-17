// Dessin d'un dé (SVG, cadre de 100 × 100) : la forme, la face écrite, les reflets de la matière. Les couleurs viennent de variables CSS.
import { faceEcrite, type DePhysique, type Forme } from '../table/des'; // face à écrire

const NS = 'http://www.w3.org/2000/svg'; // espace de noms SVG

// Contour de chaque forme (points) ; le d2 est un disque et le d6 un carré arrondi.
const POINTS: Partial<Record<Forme, string>> = {
  d4: '50,6 96,88 4,88',
  d8: '50,3 92,50 50,97 8,50',
  d10: '50,3 91,40 50,97 9,40', dizaines: '50,3 91,40 50,97 9,40', unites: '50,3 91,40 50,97 9,40',
  d12: '50,4 95,37 78,91 22,91 5,37', d12a: '50,4 95,37 78,91 22,91 5,37',
  d20: '50,3 91,26 91,74 50,97 9,74 9,26',
};
// Traits décoratifs (arêtes visibles) de certaines formes.
const ARETES: Partial<Record<Forme, string>> = {
  d20: 'M50 3 L50 97 M9 26 L91 74 M91 26 L9 74', d8: 'M8 50 L92 50', d4: 'M50 6 L50 88',
  d12: 'M50 4 L50 30 M5 37 L28 52 M95 37 L72 52 M22 91 L36 70 M78 91 L64 70', d12a: 'M50 4 L50 30 M5 37 L28 52 M95 37 L72 52 M22 91 L36 70 M78 91 L64 70',
};
// Les symboles (œil, rune de Gandalf, rune du D6), tracés dans un cadre de 100.
const GLYPHES = {
  oeil: { trait: ['M6 50 Q50 6 94 50 Q50 94 6 50 Z', 'M50 34 A16 16 0 1 1 49.99 34 Z', 'M30 31 L24 17', 'M50 22 L50 8', 'M70 31 L76 17', 'M30 69 L24 83', 'M50 78 L50 92', 'M70 69 L76 83'], plein: ['M50 37 Q58 50 50 63 Q42 50 50 37 Z'], largeur: 5 },
  gandalf: { trait: ['M42 94 L42 24', 'M42 24 Q42 8 58 8 Q72 8 72 22 Q72 30 64 32', 'M42 58 L74 38', 'M42 58 L74 78', 'M24 42 L42 58'], plein: ['M21 31 L27 41 L21 51 L15 41 Z'], largeur: 7 },
  rune: { trait: ['M14 30 Q50 22 86 30', 'M46 27 L46 64 Q46 86 70 80'], plein: [], largeur: 11 },
} as const;

// Crée un élément SVG.
function s<K extends keyof SVGElementTagNameMap>(nom: K, attrs: Record<string, string>): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, nom);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}

// Réserves de dessin partagées (dégradés, grains) : posées une fois dans la page.
export function installerDefsDes(): void {
  if (document.getElementById('de-defs')) return; // déjà là
  const svg = s('svg', { id: 'de-defs', width: '0', height: '0', 'aria-hidden': 'true' });
  svg.style.position = 'absolute';
  svg.innerHTML = // contenu fixe écrit ici, jamais de texte venant de l'utilisateur
    '<defs>' +
    '<radialGradient id="de-reflet" cx="32%" cy="24%" r="75%"><stop offset="0" stop-color="#fff" stop-opacity="0.55"/><stop offset="0.45" stop-color="#fff" stop-opacity="0.08"/><stop offset="1" stop-color="#000" stop-opacity="0.35"/></radialGradient>' +
    '<linearGradient id="de-mat-metal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.7"/><stop offset="0.35" stop-color="#000" stop-opacity="0.25"/><stop offset="0.55" stop-color="#fff" stop-opacity="0.45"/><stop offset="1" stop-color="#000" stop-opacity="0.5"/></linearGradient>' +
    '<linearGradient id="de-mat-verre" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.8"/><stop offset="0.3" stop-color="#fff" stop-opacity="0.1"/><stop offset="1" stop-color="#fff" stop-opacity="0.3"/></linearGradient>' +
    '<pattern id="de-mat-bois" width="12" height="100" patternUnits="userSpaceOnUse"><path d="M2 0 Q5 50 2 100 M8 0 Q6 50 9 100" stroke="#000" stroke-opacity="0.28" stroke-width="1.3" fill="none"/></pattern>' +
    '<pattern id="de-mat-os" width="26" height="26" patternUnits="userSpaceOnUse"><circle cx="5" cy="7" r="1.4" fill="#000" fill-opacity="0.25"/><circle cx="18" cy="19" r="1.1" fill="#000" fill-opacity="0.22"/><circle cx="21" cy="5" r="0.9" fill="#000" fill-opacity="0.2"/></pattern>' +
    '<pattern id="de-mat-pierre" width="34" height="34" patternUnits="userSpaceOnUse"><circle cx="6" cy="9" r="2.4" fill="#fff" fill-opacity="0.16"/><circle cx="24" cy="6" r="1.6" fill="#000" fill-opacity="0.3"/><circle cx="14" cy="26" r="2.8" fill="#000" fill-opacity="0.22"/><circle cx="29" cy="25" r="1.4" fill="#fff" fill-opacity="0.18"/></pattern>' +
    '</defs>';
  document.body.append(svg);
}

// Une figure de dé : l'élément et de quoi changer sa face (pour le roulement).
export interface FigureDe { el: SVGSVGElement; face: (p: DePhysique) => void }

// Dessine un dé. La couleur du corps et de l'encre, la matière : par les attributs data-de-* du parent (voir table.css).
export function creerFigureDe(p: DePhysique): FigureDe {
  const svg = s('svg', { viewBox: '0 0 100 100', class: 'de-fig', 'aria-hidden': 'true' });
  const pts = POINTS[p.forme];
  const corps = p.forme === 'd2' ? s('circle', { cx: '50', cy: '50', r: '45' }) : pts ? s('polygon', { points: pts }) : s('rect', { x: '8', y: '8', width: '84', height: '84', rx: '16' });
  corps.setAttribute('class', 'de-corps'); corps.setAttribute('stroke-linejoin', 'round');
  const mat = corps.cloneNode() as SVGElement; mat.setAttribute('class', 'de-mat'); // matière : grain ou reflet propre
  const reflet = corps.cloneNode() as SVGElement; reflet.setAttribute('class', 'de-reflet');
  svg.append(corps, mat, reflet);
  const ar = ARETES[p.forme];
  if (ar) svg.append(s('path', { d: ar, class: 'de-arete' }));
  const haut = p.forme === 'd4' ? 66 : p.forme.startsWith('d10') || p.forme === 'dizaines' || p.forme === 'unites' ? 50 : 52; // centre du texte
  const texte = s('text', { x: '50', y: String(haut), class: 'de-chiffre', 'text-anchor': 'middle', 'dominant-baseline': 'central' });
  const glyphe = s('g', { class: 'de-glyphe' });
  svg.append(texte, glyphe);
  const face = (q: DePhysique): void => {
    const f = faceEcrite(q);
    const petiteRune = q.forme === 'd6s' && q.face === 6; // D6 runes : le 6 garde son chiffre et gagne une petite rune
    const t = petiteRune ? '6' : 'texte' in f ? f.texte : ''; // texte sûr
    texte.textContent = t;
    texte.setAttribute('y', String(petiteRune ? 36 : haut));
    texte.setAttribute('font-size', String(q.forme === 'd2' ? 46 : t.length >= 2 ? 34 : petiteRune ? 36 : 44));
    glyphe.replaceChildren();
    const nom = petiteRune ? 'rune' : 'glyphe' in f ? f.glyphe : null;
    if (nom) {
      const g = GLYPHES[nom]; // symbole centré
      const transform = petiteRune ? 'translate(33 54) scale(0.34)' : 'translate(22 24) scale(0.56)';
      const grp = s('g', { transform, fill: 'none', stroke: 'currentColor', 'stroke-width': String(g.largeur), 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
      for (const d of g.trait) grp.append(s('path', { d }));
      for (const d of g.plein) grp.append(s('path', { d, fill: 'currentColor' }));
      glyphe.append(grp);
    }
  };
  face(p);
  return { el: svg, face };
}
