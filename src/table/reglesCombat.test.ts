// Tests des règles de combat : manœuvres, dégâts, Coup perforant, Gravité des Blessures.
import { describe, expect, it } from 'vitest';
import { bonusPerforation, coupPerforant, desManoeuvre, desProtection, gravite, nombreDans, perteEndurance, positionsRalliees, puissanceIntimidee, symbolesReussite, texteGravite, MANOEUVRES } from './reglesCombat';

describe('règles de combat', () => {
  it('une manœuvre par position, Arpenteur compris', () => {
    expect(Object.keys(MANOEUVRES).sort()).toEqual(['arriere', 'avancee', 'defensive', 'escarmouche', 'exposee']);
    expect(MANOEUVRES.escarmouche.competences).toEqual(['athletisme', 'inspection']);
  });
  it('portée des manœuvres selon les runes', () => {
    expect([0, 1, 2, 3].map(puissanceIntimidee)).toEqual([1, 2, null, null]);
    expect(positionsRalliees(0)).toEqual(['avancee']); expect(positionsRalliees(2)).toHaveLength(3);
    expect([0, 1, 2].map(desManoeuvre)).toEqual([1, 2, 3]);
  });
  it('symboles de Réussite et perte d\'Endurance', () => {
    expect((['echec', 'reussite', 'grande', 'extraordinaire'] as const).map(symbolesReussite)).toEqual([0, 0, 1, 2]);
    expect(perteEndurance(4, 3, 0, false)).toBe(4);
    expect(perteEndurance(4, 3, 1, false)).toBe(7);
    expect(perteEndurance(7, 0, 0, true)).toBe(4); // moitié arrondie au supérieur
  });
  it('Coup perforant : 10 ou Gandalf, Perforation plafonnée à 10', () => {
    expect(coupPerforant(10)).toBe(true); expect(coupPerforant(12)).toBe(true); expect(coupPerforant(11)).toBe(false);
    expect(coupPerforant(8)).toBe(false); expect(coupPerforant(8, 1, bonusPerforation('epees'))).toBe(false);
    expect(coupPerforant(8, 1, bonusPerforation('arcs'))).toBe(true); expect(coupPerforant(7, 1, bonusPerforation('lances'))).toBe(true);
    expect(coupPerforant(null)).toBe(false);
  });
  it('Gravité des Blessures', () => {
    expect(gravite(12)).toEqual({ genre: 'legere' }); expect(gravite(11)).toEqual({ genre: 'fatale' }); expect(gravite(6)).toEqual({ genre: 'severe', jours: 6 });
    expect(texteGravite(gravite(1))).toContain('1 jour pour'); expect(texteGravite(gravite(11))).toContain('agonie');
  });
  it('lit les nombres des fiches', () => {
    expect(desProtection('3d')).toBe(3); expect(desProtection('')).toBe(0); expect(nombreDans('16/18')).toBe(16); expect(nombreDans('–')).toBeNull();
  });
});
