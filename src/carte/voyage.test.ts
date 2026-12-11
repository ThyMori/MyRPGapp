// Tests de la règle de voyage.
import { describe, expect, it } from 'vitest'; // outils de test
import { chanceEtape, difficulteDeDenivele, malusPeriode, regrouper, suiteDe, tempsEstime, tempsEtape } from './voyage'; // module testé

describe('voyage', () => {
  it('la difficulté suit le dénivelé, une descente compte moitié', () => {
    expect(difficulteDeDenivele(5)).toBe(0); // plat
    expect(difficulteDeDenivele(40)).toBe(1); // pente douce
    expect(difficulteDeDenivele(90)).toBe(2); // forte pente
    expect(difficulteDeDenivele(160)).toBe(3); // raide
    expect(difficulteDeDenivele(-160)).toBe(2); // descente de 160 m = 80 m de montée
    expect(difficulteDeDenivele(null)).toBe(0); // inconnu
  });
  it('regroupe les cases de même difficulté', () => {
    const cs = ['a', 'b', 'c', 'd']; // quatre cases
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
    expect(tempsEstime([{ cases: ['a'], diff: 1 }])).toBe(30 * 60_000); // une case moyenne = 30 min
  });
});

describe('cartes manuscrites', () => {
  it('une case est couverte dans le rayon de la carte', async () => {
    const { couverte } = await import('./etat'); // module testé
    const { cellDe, disqueDe, distanceCases } = await import('../monde/grille'); // grille mondiale
    const c0 = cellDe({ lat: 44.76, lon: -0.64 }); // centre
    const cartes = [{ id: 'a', nom: 'Test', centre: c0, rayon: 2 }]; // une carte de 2 cases de rayon
    const loin = disqueDe(c0, 5).find((c) => distanceCases(c0, c) === 5) as string; // une case à 5 pas
    expect(couverte(cartes, disqueDe(c0, 1)[1], distanceCases)).toBe(true); // dedans
    expect(couverte(cartes, loin, distanceCases)).toBe(false); // dehors
    expect(couverte([], c0, distanceCases)).toBe(false); // aucune carte
  });
  it('les cartes abîmées sont remises en ordre', async () => {
    const { sanitizeEtat } = await import('./etat'); // module testé
    const e = sanitizeEtat({ cartes: [{ rayon: 999 }, 'x'] }, 1000); // valeurs absurdes
    expect(e.cartes[0].rayon).toBe(15); // rayon borné
    expect(e.cartes.length).toBe(2); // deux entrées gardées, remises en ordre
  });
});
