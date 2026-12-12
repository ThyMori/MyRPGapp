// Tests du glissement qui ouvre le tiroir.
import { describe, expect, it } from 'vitest'; // outils de test
import { fermeTiroir, ouvreTiroir } from './glissement'; // code testé

describe('glissement du tiroir', () => {
  it('ouvre depuis le bord', () => {
    expect(ouvreTiroir(10, 120, 5)).toBe(true); // parti du bord, vers la droite
  });
  it("n'ouvre pas depuis le milieu de l'écran", () => {
    expect(ouvreTiroir(150, 200, 0)).toBe(false); // navigation sur la carte
  });
  it("n'ouvre pas si le geste est court ou vertical", () => {
    expect(ouvreTiroir(5, 30, 0)).toBe(false); // trop court
    expect(ouvreTiroir(5, 100, 80)).toBe(false); // trop diagonal
  });
  it('ferme vers la gauche', () => {
    expect(fermeTiroir(-100, 10)).toBe(true); // glissé vers la gauche
    expect(fermeTiroir(100, 0)).toBe(false); // mauvais sens
  });
});
