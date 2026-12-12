import { describe, expect, it } from 'vitest'; // outils de test
import { distanceKm, longueurKm, texteDistance } from './mesure'; // code testé

describe('mesure', () => {
  it('un degré de latitude fait environ 111 km', () => {
    expect(distanceKm({ lon: 0, lat: 0 }, { lon: 0, lat: 1 })).toBeCloseTo(111.19, 1);
  });
  it('Canéjan - Lésigny : environ 530 km', () => {
    const d = distanceKm({ lon: -0.654, lat: 44.763 }, { lon: 2.615, lat: 48.744 }); // vol d'oiseau
    expect(d).toBeGreaterThan(500);
    expect(d).toBeLessThan(560);
  });
  it('distance nulle entre deux points identiques', () => {
    expect(distanceKm({ lon: 5, lat: 5 }, { lon: 5, lat: 5 })).toBe(0);
  });
  it('longueur d\'une ligne brisée = somme des segments', () => {
    const p = [{ lon: 0, lat: 0 }, { lon: 0, lat: 1 }, { lon: 0, lat: 2 }]; // trois points alignés
    expect(longueurKm(p)).toBeCloseTo(222.39, 1);
    expect(longueurKm([])).toBe(0);
  });
  it('texte lisible', () => {
    expect(texteDistance(0.42)).toBe('420 m');
    expect(texteDistance(1)).toBe('1,00 km');
    expect(texteDistance(12.34)).toBe('12,3 km');
    expect(texteDistance(530.4)).toBe('530 km');
  });
});
