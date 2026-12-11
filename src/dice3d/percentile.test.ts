// Tests du d100 fait de deux d10 et de la forme du d10.
import { describe, expect, it } from 'vitest'; // outils de test
import { joinD100, splitD100 } from './percentile'; // fonctions testées
import { trapezoFaces, trapezoValues } from './faces'; // faces du d10

describe('d100 en deux d10', () => {
  it('découpe et recolle tous les résultats', () => {
    for (let n = 1; n <= 100; n++) {
      const { tens, units } = splitD100(n); // les deux dés
      expect(tens).toBeGreaterThanOrEqual(0); expect(tens).toBeLessThanOrEqual(9); // dizaines valides
      expect(units).toBeGreaterThanOrEqual(0); expect(units).toBeLessThanOrEqual(9); // unités valides
      expect(joinD100(tens, units)).toBe(n); // aller-retour exact
    }
  });
  it('lit 100 comme « 00 » et 0, et 5 comme « 00 » et 5', () => {
    expect(splitD100(100)).toEqual({ tens: 0, units: 0 }); // 100
    expect(splitD100(5)).toEqual({ tens: 0, units: 5 }); // 05
    expect(splitD100(40)).toEqual({ tens: 4, units: 0 }); // 40
  });
  it('refuse ce qui n’est pas un jet de d100', () => {
    expect(() => splitD100(0)).toThrow(); // zéro
    expect(() => splitD100(101)).toThrow(); // trop grand
  });
});

describe('faces du d10', () => {
  const faces = trapezoFaces(); // les 10 faces
  it('en compte 10, unitaires, distinctes, toutes à la même distance du centre', () => {
    expect(faces).toHaveLength(10); // un d10 a 10 faces
    const dist = faces[0].normal.dot(faces[0].center); // distance de la première face
    for (const f of faces) {
      expect(f.normal.length()).toBeCloseTo(1, 5); // normale unitaire
      expect(f.normal.dot(f.center)).toBeCloseTo(dist, 3); // même distance : les faces sont planes et congruentes
      expect(Math.abs(f.up.dot(f.normal))).toBeLessThan(1e-6); // haut du texte perpendiculaire
    }
    for (let i = 0; i < 10; i++) for (let j = i + 1; j < 10; j++) expect(faces[i].normal.dot(faces[j].normal)).toBeLessThan(0.99); // directions distinctes
  });
  it('porte chaque valeur de 0 à 9 une fois, les faces opposées faisant 9', () => {
    const v = trapezoValues(faces); // valeurs
    expect([...v].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]); // une fois chacune
    for (let i = 0; i < 10; i++) {
      let j = -1; // face opposée = la plus opposée
      for (let k = 0; k < 10; k++) if (k !== i && (j < 0 || faces[k].normal.dot(faces[i].normal) < faces[j].normal.dot(faces[i].normal))) j = k; // plus petit produit scalaire
      expect(v[i] + v[j]).toBe(9); // somme 9
    }
  });
});
