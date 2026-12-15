// Tests des marques de fiche : lecture, nom des photocopies.
import { describe, expect, it } from 'vitest';
import { dansLaBoite, lireMarques, nomDeCopie } from './marques';

describe('lireMarques', () => {
  it('ne garde que ce qui est bien formé', () => {
    expect(lireMarques({ pnj: true })).toEqual({ pnj: true });
    expect(lireMarques({ pnj: 'oui' })).toEqual({});
    expect(lireMarques(null)).toEqual({});
  });
  it("une photocopie exige son original", () => {
    expect(lireMarques({ copie: true })).toEqual({});
    expect(lireMarques({ copie: true, copieDe: 'a1' })).toEqual({ copie: true, copieDe: 'a1' });
  });
});

describe('nomDeCopie', () => {
  it('commence à #1', () => expect(nomDeCopie('Garde', [])).toBe('Garde #1'));
  it('continue après le plus grand numéro', () => expect(nomDeCopie('Garde', ['Garde #1', 'Garde #3', 'Autre #9'])).toBe('Garde #4'));
  it('nom vide', () => expect(nomDeCopie('  ', [])).toBe('Sans nom #1'));
});

describe('dansLaBoite', () => {
  it('cache les copies', () => {
    expect(dansLaBoite({})).toBe(true);
    expect(dansLaBoite({ copie: true, copieDe: 'x' })).toBe(false);
  });
});
