import { describe, expect, it } from 'vitest'; // outils de test
import { abrege, garderJetons, nettoyerJetons, ordreJeton, pincerJeton, poserJeton, redimensionnerJeton, retirerJeton, teinte, JETON_W_MIN } from './jetons'; // fonctions testées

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
    let j = poserJeton([], 'a', 'p1', { x: 100, y: 100 }, 1000, 5); // premier
    j = poserJeton(j, 'b', 'p1', { x: 300, y: 100 }, 1000, 6); // deuxième, même personnage
    expect(j).toHaveLength(2); expect(j[1].z).toBe(7); // devant
    const r = retirerJeton(j, 'a'); // efface le premier
    expect(r.map((o) => o.id)).toEqual(['b']); // l'autre reste
  });
  it('garde la taille dans les bornes et le centre au pincement', () => {
    const o = poserJeton([], 'a', 'p', { x: 0, y: 0 }, 1000, 0)[0]; // un jeton
    expect(redimensionnerJeton(o, -9999, -9999).w).toBe(JETON_W_MIN); // minimum
    const p = pincerJeton(o, 2); // double
    expect(p.x + p.w / 2).toBeCloseTo(o.x + o.w / 2); // même centre
    expect(ordreJeton([o], 'a', 9)[0].z).toBe(9); // ordre
  });
  it('oublie les jetons des personnages supprimés et nettoie le stockage', () => {
    const o = poserJeton([], 'a', 'p', { x: 0, y: 0 }, 1000, 0); // un jeton
    expect(garderJetons(o, new Set(['q']))).toEqual([]); // personnage disparu
    expect(nettoyerJetons([{ type: 'jeton', id: 'x', persoId: 'p', w: 1e9 }, { type: 'autre' }, 3])).toHaveLength(1); // seul le valide
    expect(nettoyerJetons('nimportequoi')).toEqual([]); // rien
  });
});
