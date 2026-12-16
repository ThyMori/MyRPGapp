// Vue qui montre tous les objets posés sur la table (ou la vue de départ si la table est vide). Pure, testée.
import { hauteur, type ObjetCarte } from './objets'; // taille d'une carte posée
import { boiteDe, vueSur, type Rect } from './vueSur'; // cadrage
import { vueDepart, type Vue } from './vue'; // vue

// largeur, hauteurEcran : taille de la table à l'écran (pixels) ; marge : part libre de chaque côté (0,08 = 8 %) ; autres : rectangles d'autres objets (fiches…).
export function vueTout(objets: readonly ObjetCarte[], largeur: number, hauteurEcran: number, marge = 0.08, autres: readonly Rect[] = []): Vue {
  const boite = boiteDe([...objets.map((o) => ({ x: o.x, y: o.y, w: o.w, h: hauteur(o) })), ...autres]); // boîte de tout
  if (!boite || !(largeur > 0) || !(hauteurEcran > 0)) return vueDepart(); // rien à montrer : retour à l'origine
  return vueSur(boite, largeur, hauteurEcran, marge); // tout rentre
}
