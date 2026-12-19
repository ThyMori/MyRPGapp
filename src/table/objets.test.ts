// Tests des cartes posées sur la table (pose, redimensionnement, rognage, nettoyage).
import { describe, expect, it } from 'vitest'; // outils de test
import {
  changerOrdre, echelle, hauteur, largeurDepart, majGrille, nettoyerObjets, pincerObjet, poserCarte, redimensionner, retirerObjet, retirerParImages,
  rogner, sansRogne, tailleOrigine, type ObjetCarte,
} from './objets'; // fonctions testées
import { grilleDefaut } from './grilleCarte'; // grille

const carte = { carteId: 'c1', imageId: 'i1', nom: 'Donjon', w: 2000, h: 1000 }; // une carte du menu
function un(): ObjetCarte {
  return { ...poserCarte([], 'o1', carte, { x: 500, y: 300 }, 1000)[0], w: 600, x: 200, y: 150 }; // une carte posée, réduite à 600 unités de large (0,3 unité par pixel)
}

describe('pose', () => {
  it('centre la carte sur le point de dépôt, à taille raisonnable', () => {
    const o = un(); // la carte
    expect(poserCarte([], 'o2', carte, { x: 500, y: 300 }, 1000)[0].w).toBe(2000); // résolution native : 1 pixel = 1 unité
    expect(o.w).toBe(600); // (fixture réduite)
    expect(hauteur(o)).toBe(300); // ratio 2:1 gardé
    expect(o.x + o.w / 2).toBe(500); // centrée en x
    expect(o.y + hauteur(o) / 2).toBe(300); // centrée en y
  });
  it("garde la taille réelle d'une petite image", () => {
    expect(largeurDepart(200, 1000)).toBe(200); // pas d'agrandissement
  });
  it('ne dépend pas du zoom : un pays est plus grand qu\'une région, quelle que soit la vue', () => {
    expect(largeurDepart(2000, 100)).toBe(largeurDepart(2000, 100000)); expect(largeurDepart(2000, 1)).toBeGreaterThan(largeurDepart(900, 1));
    expect(largeurDepart(9000)).toBe(4000); expect(largeurDepart(5)).toBe(40);
  });
  it('peut poser la même carte plusieurs fois, la dernière devant', () => {
    const l = poserCarte(poserCarte([], 'a', carte, { x: 0, y: 0 }, 1000), 'b', carte, { x: 10, y: 10 }, 1000); // deux fois
    expect(l.length).toBe(2); // deux objets
    expect(l[1].z).toBeGreaterThan(l[0].z); // la seconde est devant
  });
  it('change l\'ordre et retire sans toucher aux autres', () => {
    const l = poserCarte(poserCarte([], 'a', carte, { x: 0, y: 0 }, 1000), 'b', carte, { x: 10, y: 10 }, 1000); // deux
    const d = changerOrdre(l, 'a', 'devant'); // a passe devant
    expect(d.find((o) => o.id === 'a')!.z).toBeGreaterThan(d.find((o) => o.id === 'b')!.z); // a devant b
    const r = changerOrdre(d, 'a', 'derriere'); // puis derrière
    expect(r.find((o) => o.id === 'a')!.z).toBeLessThan(r.find((o) => o.id === 'b')!.z); // a derrière b
    expect(retirerObjet(r, 'a').map((o) => o.id)).toEqual(['b']); // retrait
  });
});

describe('redimensionner', () => {
  it('garde le ratio et le coin opposé en place (coin bas droit)', () => {
    const o = un(); // 600 × 300
    const n = redimensionner(o, 'se', 100, 50); // tire vers le bas droit
    expect(n.w).toBe(700); // +100
    expect(hauteur(n)).toBeCloseTo(350); // ratio gardé
    expect(n.x).toBe(o.x); // coin haut gauche fixe
    expect(n.y).toBe(o.y);
  });
  it('garde le coin bas droit fixe quand on tire le coin haut gauche', () => {
    const o = un(); // carte de départ
    const n = redimensionner(o, 'no', -100, -50); // tire vers le haut gauche
    expect(n.x + n.w).toBeCloseTo(o.x + o.w); // bord droit fixe
    expect(n.y + hauteur(n)).toBeCloseTo(o.y + hauteur(o)); // bord bas fixe
    expect(n.w).toBe(700); // plus grande
  });
  it('ne devient jamais minuscule', () => {
    expect(redimensionner(un(), 'se', -100000, -100000).w).toBeGreaterThanOrEqual(40); // plancher
  });
  it('pince autour du centre', () => {
    const o = un(); // carte
    const n = pincerObjet(o, 2); // double
    expect(n.w).toBe(1200); // largeur doublée
    expect(n.x + n.w / 2).toBeCloseTo(o.x + o.w / 2); // même centre
  });
});

describe('rognage', () => {
  it("laisse l'image à sa place à l'écran", () => {
    const o = un(); // image entière, 0,3 canevas par pixel
    const n = rogner(o, 'o', 60, 0); // coupe 60 unités à gauche = 10 % de la largeur
    expect(n.rogne.x).toBeCloseTo(0.1); // 10 % rogné
    expect(n.rogne.w).toBeCloseTo(0.9); // reste 90 %
    expect(n.x).toBeCloseTo(o.x + 60); // le bord gauche a avancé
    expect(echelle(n)).toBeCloseTo(echelle(o)); // même échelle : l'image n'a pas bougé
  });
  it('rogne en bas et à droite', () => {
    const o = un(); // carte
    const n = rogner(o, 'se', -60, -30); // 10 % de chaque côté
    expect(n.rogne.w).toBeCloseTo(0.9); // largeur
    expect(n.rogne.h).toBeCloseTo(0.9); // hauteur
    expect(n.x).toBe(o.x); // le coin haut gauche ne bouge pas
  });
  it('ne dépasse jamais l\'image ni ne devient vide', () => {
    const o = un(); // carte
    expect(rogner(o, 'o', -5000, 0).rogne.x).toBe(0); // pas avant le bord de l'image
    expect(rogner(o, 'e', -50000, 0).rogne.w).toBeCloseTo(0.03); // minimum
  });
  it("revient à l'image entière sans rogne, à la même échelle", () => {
    const o = rogner(rogner(un(), 'o', 60, 0), 's', -30, -30); // rognée
    const n = sansRogne(o); // enlevée
    expect(n.rogne).toEqual({ x: 0, y: 0, w: 1, h: 1 }); // entière
    expect(echelle(n)).toBeCloseTo(echelle(o)); // échelle gardée
  });
  it("remet à la taille d'origine autour du centre", () => {
    const o = un(); // 600 de large pour 2000 pixels
    const n = tailleOrigine(o); // un pixel = une unité
    expect(n.w).toBeCloseTo(2000); // taille de l'image
    expect(n.x + n.w / 2).toBeCloseTo(o.x + o.w / 2); // même centre
  });
});

describe('nettoyage', () => {
  it('accepte une liste valide telle quelle', () => {
    const l = poserCarte([], 'o1', { ...carte, grille: grilleDefaut() }, { x: 0, y: 0 }, 1000); // une carte avec grille
    expect(nettoyerObjets(JSON.parse(JSON.stringify(l)))).toEqual(l); // aller-retour sans perte
  });
  it('écarte le faux sans erreur', () => {
    expect(nettoyerObjets('x')).toEqual([]); // pas une liste
    const l = nettoyerObjets([null, 3, { type: 'autre' }, { type: 'carte', id: 'a', carteId: 'c', imageId: '' }, { type: 'carte', id: 'b', carteId: 'c', imageId: 'i', x: 'abc', w: -5, rogne: { x: 5, y: -2, w: 0, h: 9 } }]); // mélange
    expect(l.length).toBe(1); // seul « b » reste
    expect(l[0].w).toBe(40); // largeur remise dans les limites
    expect(l[0].rogne.x + l[0].rogne.w).toBeLessThanOrEqual(1); // cadre dans l'image
  });
  it('refuse les doublons d\'identifiant', () => {
    const o = { type: 'carte', id: 'a', carteId: 'c', imageId: 'i' }; // un objet
    expect(nettoyerObjets([o, o]).length).toBe(1); // une seule fois
  });
  it('met à jour la grille de toutes les copies et retire celles dont l\'image est effacée', () => {
    const l = poserCarte(poserCarte([], 'a', carte, { x: 0, y: 0 }, 1000), 'b', carte, { x: 9, y: 9 }, 1000); // deux copies
    const g = { ...grilleDefaut(), actif: true }; // grille allumée
    expect(majGrille(l, 'c1', g).every((o) => o.grille?.actif)).toBe(true); // les deux à jour
    expect(retirerParImages(l, ['i1'])).toEqual([]); // images effacées
  });
});
