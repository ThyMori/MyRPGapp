import { describe, expect, it } from 'vitest'; // outils de test
import { dansRectangle } from './zone'; // fonction testée

describe('dansRectangle', () => {
  const r = { left: 10, right: 20, top: 10, bottom: 20 }; // un carré
  it('dedans et dehors', () => {
    expect(dansRectangle(15, 15, r)).toBe(true); // au milieu
    expect(dansRectangle(25, 15, r)).toBe(false); // à droite
  });
  it('la marge élargit la zone', () => {
    expect(dansRectangle(25, 15, r, 6)).toBe(true); // tolérance du doigt
    expect(dansRectangle(40, 15, r, 6)).toBe(false); // trop loin
  });
});
