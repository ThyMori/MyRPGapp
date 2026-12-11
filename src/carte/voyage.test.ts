// Tests de la règle de voyage.
import { describe, expect, it } from 'vitest'; // outils de test
import { chanceEtape, difficulteDeDenivele, malusPeriode, regrouper, suiteDe, tempsEstime, tempsEtape } from './voyage'; // module testé

describe('voyage', () => {
  it('la difficulté suit le dénivelé, une descente compte moitié', () => {
    expect(difficulteDeDenivele(3)).toBe(0); // plat
    expect(difficulteDeDenivele(20)).toBe(1); // pente douce
    expect(difficulteDeDenivele(45)).toBe(2); // forte pente
    expect(difficulteDeDenivele(80)).toBe(3); // raide
    expect(difficulteDeDenivele(-80)).toBe(2); // descente de 80 m = 40 m de montée
    expect(difficulteDeDenivele(null)).toBe(0); // inconnu
  });
  it('regroupe les cases de même difficulté', () => {
    const cs = [{ q: 1, r: 0 }, { q: 2, r: 0 }, { q: 3, r: 0 }, { q: 4, r: 0 }]; // quatre cases
    const e = regrouper(cs, [0, 0, 2, 0]); // facile, facile, difficile, facile
    expect(e.map((x) => x.cases.length)).toEqual([2, 1, 1]); // trois étapes
    expect(e.map((x) => x.diff)).toEqual([0, 2, 0]); // difficultés
  });
  it('la chance prend la meilleure base et retire les malus', () => {
    expect(chanceEtape(12, 10, 0, 'Jour')).toBe(60); // CON×5
    expect(chanceEtape(10, 70, 0, 'Jour')).toBe(70); // Orientation meilleure
    expect(chanceEtape(10, 10, 2, 'Nuit')).toBe(5); // 50 − 25 − 20
    expect(chanceEtape(5, 10, 3, 'Nuit')).toBe(0); // jamais négative
    expect(malusPeriode('Aube')).toBe(10); // lumière faible
  });
  it('les issues changent le temps et peuvent égarer', () => {
    expect(suiteDe('critique').facteur).toBeLessThan(1); // plus vite
    expect(suiteDe('reussite').facteur).toBe(1); // normal
    expect(suiteDe('echec').facteur).toBeGreaterThan(1); // plus lent
    expect(suiteDe('maladresse').egare).toBe(true); // égaré
    expect(suiteDe('echec').egare).toBe(false); // pas égaré
  });
  it('calcule les temps', () => {
    expect(tempsEtape(3, 0, 1)).toBe(3 * 20 * 60_000); // trois cases faciles = 1 h
    expect(tempsEtape(2, 3, 1)).toBe(2 * 20 * 60_000 * 3); // très difficile ×3
    expect(tempsEstime([{ cases: [{ q: 1, r: 0 }], diff: 1 }])).toBe(30 * 60_000); // une case moyenne = 30 min
  });
});

describe('cartes manuscrites', () => {
  it('une case est couverte dans le rayon de la carte', async () => {
    const { couverte } = await import('./etat'); // module testé
    const cartes = [{ id: 'a', nom: 'Test', centre: { q: 0, r: 0 }, rayon: 3 }]; // une carte de 3 cases
    expect(couverte(cartes, { q: 2, r: 1 })).toBe(true); // dedans
    expect(couverte(cartes, { q: 5, r: 0 })).toBe(false); // dehors
    expect(couverte([], { q: 0, r: 0 })).toBe(false); // aucune carte
  });
  it('les cartes abîmées sont remises en ordre', async () => {
    const { sanitizeEtat } = await import('./etat'); // module testé
    const e = sanitizeEtat({ cartes: [{ rayon: 999 }, 'x'] }, 1000); // valeurs absurdes
    expect(e.cartes[0].rayon).toBe(30); // rayon borné
    expect(e.cartes.length).toBe(2); // deux entrées gardées, remises en ordre
  });
});
