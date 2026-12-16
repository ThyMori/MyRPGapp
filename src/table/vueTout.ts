// Vue qui montre tous les objets posés sur la table (ou la vue de départ si la table est vide). Pure, testée.
import { hauteur, type ObjetCarte } from './objets'; // taille d'une carte posée
import { ZOOM_MAX, vueDepart, type Vue } from './vue'; // vue

// largeur, hauteur : taille de la table à l'écran (pixels) ; marge : part libre de chaque côté (0,08 = 8 %).
export function vueTout(objets: readonly ObjetCarte[], largeur: number, hauteurEcran: number, marge = 0.08): Vue {
  if (objets.length === 0 || !(largeur > 0) || !(hauteurEcran > 0)) return vueDepart(); // rien à montrer : retour à l'origine
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; // boîte englobante (canevas)
  for (const o of objets) { x0 = Math.min(x0, o.x); y0 = Math.min(y0, o.y); x1 = Math.max(x1, o.x + o.w); y1 = Math.max(y1, o.y + hauteur(o)); } // agrandit la boîte
  const bw = Math.max(1, x1 - x0), bh = Math.max(1, y1 - y0); // taille de la boîte (jamais nulle)
  const zoom = Math.min(ZOOM_MAX, (largeur * (1 - 2 * marge)) / bw, (hauteurEcran * (1 - 2 * marge)) / bh); // tout rentre dans les deux sens
  return { zoom, tx: largeur / 2 - ((x0 + x1) / 2) * zoom, ty: hauteurEcran / 2 - ((y0 + y1) / 2) * zoom }; // boîte centrée
}
