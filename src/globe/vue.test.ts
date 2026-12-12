// Tests de la logique pure du globe.
import { describe, expect, it } from 'vitest'; // outils de test
import { borner, centrerSur, lireVue, montrerRegions, nommerPays, normaliserLon, tourner, zoomer, ZOOM_MAX, ZOOM_MIN, zoomMaxPour } from './vue'; // code testé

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
    expect(zoomer(base, 1000000).zoom).toBe(ZOOM_MAX); // pas plus près qu'un pays
    expect(zoomer(base, 1000, 300).zoom).toBe(300); // limite propre à l'écran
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
  it('relit une vue gardée', () => {
    const v = lireVue('{"lon":2.3,"lat":48.8,"zoom":12}'); // vue valide
    expect(v?.lon).toBeCloseTo(2.3); // longitude
    expect(v?.lat).toBe(48.8); // latitude
    expect(v?.zoom).toBe(12); // zoom
    const b = lireVue('{"lon":200,"lat":99,"zoom":9999999}'); // hors bornes
    expect(b?.lon).toBeCloseTo(-160); // longitude ramenée
    expect(b?.lat).toBe(85); // latitude bornée
    expect(b?.zoom).toBe(ZOOM_MAX); // zoom borné
  });
  it('ignore une vue invalide', () => {
    expect(lireVue(null)).toBeNull(); // rien
    expect(lireVue('pas du json')).toBeNull(); // illisible
    expect(lireVue('{"lon":1}')).toBeNull(); // incomplet
  });
});

describe('zoomMaxPour', () => {
  it('donne une largeur d\'écran de 7 km', () => {
    const z = zoomMaxPour(420, 575, 3); // téléphone
    const rayonPx = (420 / 2) * 0.92 * z; // rayon du globe à l'écran
    expect((420 * 6371) / rayonPx).toBeCloseTo(3, 0); // 3 km de large
  });
  it('un écran large va plus loin qu\'un téléphone', () => {
    expect(zoomMaxPour(1000, 600)).toBeGreaterThan(zoomMaxPour(420, 575));
  });
  it('zone non mesurée : plafond', () => {
    expect(zoomMaxPour(0, 0)).toBe(ZOOM_MAX);
  });
});
