// Tests des fonds de la table.
import { describe, expect, it } from 'vitest';
import { FONDS, fondDe, fondSur, tailleFond } from './fond';
import { sanitizeTable } from './sanitize';

describe('fonds de la table', () => {
  it('le premier fond est sans texture', () => {
    expect(FONDS[0].id).toBe('aucun');
    expect(FONDS[0].fichier).toBe('');
  });
  it('un fond inconnu devient « aucun »', () => {
    expect(fondSur('zzz')).toBe('aucun');
    expect(fondSur(42)).toBe('aucun');
    expect(fondSur('bois')).toBe('bois');
    expect(fondDe(undefined).id).toBe('aucun');
  });
  it('la texture suit le zoom dans des limites', () => {
    expect(tailleFond(1)).toBe(512);
    expect(tailleFond(0.1)).toBe(64);
    expect(tailleFond(4)).toBe(2048);
    expect(tailleFond(NaN)).toBe(512);
  });
  it('la table garde son fond, nettoyé', () => {
    expect(sanitizeTable({ id: 't', nom: 'x', objets: [], fond: 'marbre' })?.fond).toBe('marbre');
    expect(sanitizeTable({ id: 't', nom: 'x', objets: [], fond: 'n_importe_quoi' })?.fond).toBe('aucun');
    expect(sanitizeTable({ id: 't', nom: 'x', objets: [] })).not.toHaveProperty('fond');
  });
});
