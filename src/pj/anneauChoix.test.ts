// Tests des listes à choix de la fiche.
import { describe, expect, it } from 'vitest';
import { aideDe, basculer, choixDe, elements, precisionsDe, trouverChoix, TOUS_DEFAUTS } from './anneauChoix';

describe('choix de la fiche', () => {
  it('reconnaît un choix sans tenir compte des accents ni de la casse', () => {
    expect(trouverChoix(choixDe('niveauVie'), 'prosperE')?.nom).toBe('Prospère');
    expect(trouverChoix(choixDe('niveauVie'), 'Inconnu')).toBeUndefined();
  });
  it('donne un rappel pour Intrépide et Longue défaite', () => {
    expect(aideDe(choixDe('avantage'), 'Longue défaite', false)).toContain("1 point d'Ombre");
    expect(aideDe(choixDe('avantage'), 'Allégeance des Dúnedain', false)).toContain('moitié');
    expect(aideDe(choixDe('avantage'), 'Intrépide', false)).toContain('VAILLANCE');
  });
  it('bascule une particularité et garde la saisie libre', () => {
    expect(basculer('Beau, Ma chose', 'Fier')).toBe('Beau, Ma chose, Fier');
    expect(basculer('Beau, Fier', 'beau')).toBe('Fier');
    expect(elements(' a, ,b ')).toEqual(['a', 'b']);
  });
  it('limite les Défauts à la voie choisie', () => {
    expect(choixDe('defauts', 'Mal du dragon').map((c) => c.nom)).toContain('Avide');
    expect(choixDe('defauts', 'Mal du dragon')).toHaveLength(4);
    expect(choixDe('defauts', '')).toHaveLength(TOUS_DEFAUTS.length);
    expect(TOUS_DEFAUTS).toHaveLength(24);
  });
  it('liste les 6 voies, 6 vocations et 6 cultures', () => {
    expect(choixDe('voieOmbre')).toHaveLength(6); expect(choixDe('vocation')).toHaveLength(6); expect(choixDe('culture')).toHaveLength(6);
  });
  it('rappelle chaque particularité reconnue', () => {
    expect(aideDe(choixDe('particularites'), 'Beau, zzz', true)).toMatch(/^Beau :/);
  });
  it('propose les six Garants et la particularité Arpenteur', () => {
    expect(choixDe('garant')).toHaveLength(6);
    expect(aideDe(choixDe('particularites'), 'Arpenteur', false)).toContain('Inspiré');
  });
  it('gère la précision de Connaissance des ennemis', () => {
    expect(precisionsDe('Connaissance des ennemis')?.choix).toContain('Orques');
    expect(basculer('Beau', 'Connaissance des ennemis (Orques)')).toBe('Beau, Connaissance des ennemis (Orques)');
    expect(basculer('Beau, Connaissance des ennemis (Orques)', 'Connaissance des ennemis')).toBe('Beau');
    expect(aideDe(choixDe('particularites'), 'Connaissance des ennemis (Orques)', true)).toContain('Champion');
  });
});
