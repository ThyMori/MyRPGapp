import type { ObjetCarte } from './objets'; // carte
import { grilleDefaut } from './grilleCarte'; // grille
import { describe, expect, it } from 'vitest'; // outils de test
import { associerJetons, dissocierJeton, jetonSous, persosDe, angleVers, orienterJeton, largeurJeton, largeurJetonDepart, abrege, garderJetons, nettoyerJetons, ordreJeton, pincerJeton, poserJeton, redimensionnerJeton, retirerJeton, teinte, JETON_W_MIN, JETON_W_DEPART } from './jetons'; // fonctions testées

describe('jetons de personnages', () => {
  it('abrège un nom', () => {
    expect(abrege('Frodon Sacquet')).toBe('FS'); // initiales
    expect(abrege('Gandalf')).toBe('Gan'); // un mot
    expect(abrege('   ')).toBe('?'); // vide
  });
  it('donne toujours la même teinte', () => {
    expect(teinte('abc')).toBe(teinte('abc')); // stable
    expect(teinte('abc')).toBeGreaterThanOrEqual(0); expect(teinte('abc')).toBeLessThan(360); // dans le cercle
  });
  it('pose plusieurs jetons du même personnage, en retire un seul', () => {
    let j = poserJeton([], 'a', 'p1', { x: 100, y: 100 }, 40, 5); // premier
    j = poserJeton(j, 'b', 'p1', { x: 300, y: 100 }, 40, 6); // deuxième, même personnage
    expect(j).toHaveLength(2); expect(j[1].z).toBe(7); // devant
    const r = retirerJeton(j, 'a'); // efface le premier
    expect(r.map((o) => o.id)).toEqual(['b']); // l'autre reste
  });
  it('garde la taille dans les bornes et le centre au pincement', () => {
    const o = poserJeton([], 'a', 'p', { x: 0, y: 0 }, 40, 0)[0]; // un jeton
    expect(redimensionnerJeton(o, -9999, -9999).w).toBe(JETON_W_MIN); // minimum
    const p = pincerJeton(o, 2); // double
    expect(p.x + p.w / 2).toBeCloseTo(o.x + o.w / 2); // même centre
    expect(ordreJeton([o], 'a', 9)[0].z).toBe(9); // ordre
  });
  it('oublie les jetons des personnages supprimés et nettoie le stockage', () => {
    const o = poserJeton([], 'a', 'p', { x: 0, y: 0 }, 40, 0); // un jeton
    expect(garderJetons(o, new Set(['q']))).toEqual([]); // personnage disparu
    expect(nettoyerJetons([{ type: 'jeton', id: 'x', persoId: 'p', w: 1e9 }, { type: 'autre' }, 3])).toHaveLength(1); // seul le valide
    expect(nettoyerJetons('nimportequoi')).toEqual([]); // rien
  });
  it('adapte la taille à un hexagone de la carte, sinon petite', () => {
    const carte = { id: 'c', type: 'carte', carteId: 'k', imageId: 'i', nom: 'n', iw: 1000, ih: 500, x: 0, y: 0, w: 2000, z: 1, rogne: { x: 0, y: 0, w: 1, h: 1 }, grille: { ...grilleDefaut(), actif: true, taille: 0.05 } } as ObjetCarte; // carte à grille
    expect(largeurJeton([carte], { x: 100, y: 100 }, 1300)).toBeCloseTo(0.6 * 0.05 * 2000); // un hexagone
    expect(largeurJeton([carte], { x: 5000, y: 100 }, 1300)).toBeCloseTo(largeurJetonDepart(1300)); // hors carte
    expect(largeurJeton([], { x: 0, y: 0 }, 1300, 17)).toBe(17); // sans grille : comme le dernier jeton
    expect(largeurJetonDepart(1300)).toBe(JETON_W_DEPART); // standard, quel que soit le zoom
    expect(largeurJetonDepart(1300, 1)).toBe(JETON_W_DEPART); expect(largeurJetonDepart(1300, 0.2) * 0.2).toBeGreaterThanOrEqual(JETON_PX_MIN); // dézoomé : jamais trop petit pour être déplacé
    expect(jetonDeplacable(largeurJeton([], { x: 0, y: 0 }, 1300, undefined, 0.1), 0.1)).toBe(true); // un jeton posé est toujours déplaçable
  });
  it("calcule et garde l'orientation", () => {
    expect(angleVers(0, -10)).toBeCloseTo(0); // vers le haut
    expect(angleVers(10, 0)).toBeCloseTo(90); // vers la droite
    expect(angleVers(0, 10)).toBeCloseTo(180); // vers le bas
    expect(angleVers(-10, 0)).toBeCloseTo(270); // vers la gauche
    const o = poserJeton([], 'a', 'p', { x: 0, y: 0 }, 40, 0)[0]; // un jeton
    expect(o.angle).toBeNull(); // sans flèche au départ
    expect(orienterJeton(o, -90).angle).toBe(270); // ramené dans 0..360
    expect(orienterJeton(orienterJeton(o, 30), null).angle).toBeNull(); // effacée
    expect(nettoyerJetons([{ type: 'jeton', id: 'x', persoId: 'p', angle: 450 }])[0].angle).toBe(90); // lu du stockage
  });
  it('associe deux jetons superposés en camembert, puis dissocie', () => {
    let j = poserJeton([], 'a', 'p1', { x: 100, y: 100 }, 40, 0); j = poserJeton(j, 'b', 'p2', { x: 110, y: 105 }, 40, 1); // deux jetons l'un sur l'autre
    expect(jetonSous(j, j[1])?.id).toBe('a'); // proposé
    expect(jetonSous(j, { ...j[1], x: 900 })).toBeNull(); // loin : rien
    j = associerJetons(j, 'a', 'b');
    expect(j).toHaveLength(1); expect(persosDe(j[0])).toEqual(['p1', 'p2']); // un seul jeton, deux personnages
    expect(jetonSous(j, { ...j[0], id: 'z', persoId: 'p2', liens: [] })).toBeNull(); // déjà associés : rien de nouveau
    const d = dissocierJeton(j, 'a', 'p1', 'n'); // retire p1
    expect(d).toHaveLength(2); expect(persosDe(d[0])).toEqual(['p2']); expect(d[1].persoId).toBe('p1'); // chacun son jeton
    expect(garderJetons(j, new Set(['p2']))[0].persoId).toBe('p2'); // personnage supprimé : le jeton se simplifie
    expect(garderJetons(j, new Set())).toEqual([]); // plus personne : disparaît
    expect(nettoyerJetons([{ type: 'jeton', id: 'x', persoId: 'p', liens: ['p', 'q', 'q', 3] }])[0].liens).toEqual(['q']); // lu du stockage
  });
});

import { JETON_PX_MIN, jetonDeplacable } from './jetons';
describe('protection des petits jetons', () => {
  it("un jeton plus petit que le plancher à l'écran ne se déplace pas", () => {
    expect(jetonDeplacable(40, 1)).toBe(true); expect(jetonDeplacable(40, 0.5)).toBe(false); expect(jetonDeplacable(JETON_PX_MIN, 1)).toBe(true);
    expect(jetonDeplacable(100, 0.3)).toBe(false); expect(jetonDeplacable(100, 0.32)).toBe(true); expect(jetonDeplacable(NaN, 1)).toBe(false);
  });
});
