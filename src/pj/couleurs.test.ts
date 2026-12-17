import { describe, expect, it } from 'vitest'; // outils de test
import { ecartTeinte, teinteSuivante } from './couleurs'; // fonctions testées

describe('couleurs des personnages', () => {
  it("mesure l'écart sur le cercle", () => {
    expect(ecartTeinte(350, 10)).toBe(20); // de l'autre côté du zéro
    expect(ecartTeinte(0, 180)).toBe(180); // opposées
  });
  it('choisit toujours une couleur bien éloignée des autres', () => {
    const prises: number[] = [];
    for (let i = 0; i < 8; i++) {
      const t = teinteSuivante(prises);
      if (prises.length > 0) expect(Math.min(...prises.map((p) => ecartTeinte(t, p)))).toBeGreaterThanOrEqual(40); // jamais deux verts voisins
      prises.push(t);
    }
    expect(new Set(prises).size).toBe(8); // toutes différentes
    expect(teinteSuivante([130, 131])).not.toBe(130); // ignore les doublons
  });
});
