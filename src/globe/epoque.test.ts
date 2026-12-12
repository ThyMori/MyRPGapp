import { describe, expect, it } from 'vitest'; // outils de test
import { biomeDe, courbe, epoqueDe, jourDeLAnnee, limiteNeige, nomMoment, nomSaison, resumeEpoque, sentir, soleil, temperatureMer } from './epoque'; // code testé

const i = (annee: number, mois = 6, jour = 21, heure = 12) => ({ annee, mois, jour, heure, minute: 0 }); // une date

describe('epoque', () => {
  it('interpole une courbe et reste constante au-delà', () => {
    const c: [number, number][] = [[0, 0], [10, 1]];
    expect(courbe(c, -5)).toBe(0);
    expect(courbe(c, 5)).toBeCloseTo(0.5);
    expect(courbe(c, 50)).toBe(1);
  });
  it('aujourd\'hui : tout existe', () => {
    const e = epoqueDe(i(2026), 45);
    expect(e.bati).toBe(1);
    expect(e.cultures).toBe(1);
    expect(e.routesMajeures && e.routesMineures).toBe(true);
  });
  it('préhistoire : ni bâti ni cultures ni routes', () => {
    const e = epoqueDe(i(-8000), 45);
    expect(e.bati).toBe(0);
    expect(e.cultures).toBe(0);
    expect(e.routesMajeures || e.routesMineures).toBe(false);
  });
  it('Moyen Âge : peu de bâti, quelques cultures, pas de routes modernes', () => {
    const e = epoqueDe(i(1300), 45);
    expect(e.bati).toBeGreaterThan(0.1);
    expect(e.bati).toBeLessThan(0.3);
    expect(e.routesMajeures).toBe(false);
  });
  it('1900 : routes importantes mais le bâti n\'est pas au maximum', () => {
    const e = epoqueDe(i(1900), 45);
    expect(e.routesMajeures).toBe(true);
    expect(e.bati).toBeLessThan(1);
  });
  it('futur lointain : le paysage se vide (hypothèse)', () => {
    const e = epoqueDe(i(3500), 45);
    expect(e.bati).toBeLessThan(0.2);
    expect(e.routesMajeures).toBe(false);
  });
  it('soleil : midi à l\'équinoxe à 45° de latitude, à 45° au sud', () => {
    const s = soleil(45, jourDeLAnnee(3, 21), 12);
    expect(s.elevation * (180 / Math.PI)).toBeCloseTo(45, 0);
    expect(Math.abs(s.azimut - Math.PI)).toBeLessThan(0.05); // plein sud
  });
  it('soleil : sous l\'horizon la nuit, plus haut en été qu\'en hiver à midi', () => {
    expect(soleil(45, 172, 0).elevation).toBeLessThan(0);
    expect(soleil(45, 172, 12).elevation).toBeGreaterThan(soleil(45, 355, 12).elevation);
  });
  it('saison : feuillage plein en été, nul en hiver, inversé au sud', () => {
    expect(epoqueDe(i(2026, 7, 19), 45).feuillage).toBe(1);
    expect(epoqueDe(i(2026, 1, 19), 45).feuillage).toBe(0);
    expect(epoqueDe(i(2026, 1, 19), -35).feuillage).toBe(1);
    expect(epoqueDe(i(2026, 10, 27), 45).automne).toBeGreaterThan(0.9);
  });
  it('l\'identifiant de style change avec l\'époque', () => {
    expect(epoqueDe(i(2026), 45).styleCle).not.toBe(epoqueDe(i(1300), 45).styleCle);
    expect(epoqueDe(i(2026, 6, 21, 8), 45).styleCle).toBe(epoqueDe(i(2026, 6, 21, 18), 45).styleCle); // l'heure ne change pas le style
  });
  it('résumé lisible', () => {
    expect(resumeEpoque(epoqueDe(i(1300), 45))).toContain('sans route');
  });
  it('biome d\'après la latitude', () => {
    expect(biomeDe(0)).toBe('tropical');
    expect(biomeDe(-20)).toBe('subtropical');
    expect(biomeDe(36)).toBe('mediterraneen');
    expect(biomeDe(44.8)).toBe('tempere');
    expect(biomeDe(62)).toBe('taiga');
    expect(biomeDe(-75)).toBe('polaire');
  });
  it('limite des neiges : haute l\'été, basse l\'hiver, nulle sous zéro', () => {
    const ete = limiteNeige(temperatureMer(45, 1)); // été à 45°
    const hiver = limiteNeige(temperatureMer(45, -1)); // hiver à 45°
    expect(ete).toBeGreaterThan(2500);
    expect(ete).toBeLessThan(4000);
    expect(hiver).toBeGreaterThan(300);
    expect(hiver).toBeLessThan(1500);
    expect(limiteNeige(temperatureMer(70, -1))).toBe(0); // en Arctique l'hiver : neige partout
  });
  it('saisons et moments', () => {
    expect(nomSaison(200, 45)).toBe('été');
    expect(nomSaison(355, 45)).toBe('hiver');
    expect(nomSaison(200, -35)).toBe('hiver'); // hémisphère sud
    expect(nomMoment(23, -0.5)).toBe('nuit');
    expect(nomMoment(6.5, 0.05)).toBe('aube');
    expect(nomMoment(20, 0.05)).toBe('crépuscule');
    expect(nomMoment(9, 0.5)).toBe('matin');
    expect(nomMoment(16, 0.5)).toBe('après-midi');
  });
  it('phrase « biome · saison · moment »', () => {
    expect(sentir(epoqueDe(i(2026, 7, 19, 9), 44.8))).toBe('tempéré · été · matin');
  });
});
