// Tests de la logique pure du globe.
import { describe, expect, it } from 'vitest'; // outils de test
import { borner, centrerSur, montrerRegions, nommerPays, normaliserLon, tourner, zoomer, ZOOM_MAX, ZOOM_MIN } from './vue'; // code testé

const base = { lon: 0, lat: 0, zoom: 1 }; // vue de départ

describe('globe', () => {
  it('borne les valeurs', () => {
    expect(borner(5, 0, 3)).toBe(3); // trop grand
    expect(borner(-1, 0, 3)).toBe(0); // trop petit
  });
  it('normalise les longitudes', () => {
    expect(normaliserLon(190)).toBe(-170); // passe l'antiméridien
    expect(normaliserLon(-190)).toBe(170); // idem dans l'autre sens
    expect(normaliserLon(45)).toBe(45); // inchangé
  });
  it('limite le zoom', () => {
    expect(zoomer(base, 0.1).zoom).toBe(ZOOM_MIN); // pas plus loin que le globe entier
    expect(zoomer(base, 1000).zoom).toBe(ZOOM_MAX); // pas plus près qu'un pays
  });
  it('tourne dans le bon sens et plus lentement quand on zoome', () => {
    const v = tourner(base, 100, 0, 200); // glisse vers la droite
    expect(v.lon).toBeLessThan(0); // le centre recule vers l'ouest
    const fin = tourner(base, 100, 0, 2000); // même geste, rayon dix fois plus grand
    expect(Math.abs(fin.lon)).toBeLessThan(Math.abs(v.lon)); // tourne moins
  });
  it('ne passe pas les pôles', () => {
    expect(tourner(base, 0, 100000, 100).lat).toBe(85); // bloqué au nord
    expect(tourner(base, 0, -100000, 100).lat).toBe(-85); // bloqué au sud
  });
  it('recentre sur une position', () => {
    const v = centrerSur(base, -0.63, 44.77); // Canéjan
    expect(v.lat).toBeCloseTo(44.77); // latitude
    expect(v.zoom).toBe(1); // zoom conservé
  });
  it('nomme le pays seulement de près', () => {
    expect(nommerPays(1)).toBe(false); // globe entier
    expect(nommerPays(5)).toBe(true); // près
  });
  it('montre les régions seulement de très près', () => {
    expect(montrerRegions(5)).toBe(false); // zoom pays : pas de régions
    expect(montrerRegions(20)).toBe(true); // plus près : régions
  });
});
