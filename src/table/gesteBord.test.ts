// Tests des balayages de panneaux.
import { describe, expect, it } from 'vitest';
import { actionBalayage, departBord, sensBalayage } from './gesteBord';

describe('balayages', () => {
  it('reconnaît un balayage horizontal rapide et long', () => {
    expect(sensBalayage(-120, 10, 200)).toBe('gauche');
    expect(sensBalayage(90, -20, 300)).toBe('droite');
  });
  it('ignore le vertical, le trop court et le trop lent', () => {
    expect(sensBalayage(-100, 90, 200)).toBeNull();
    expect(sensBalayage(30, 0, 100)).toBeNull();
    expect(sensBalayage(200, 0, 2000)).toBeNull();
    expect(sensBalayage(NaN, 0, 100)).toBeNull();
  });
  it('repère les bords de l’écran', () => {
    expect(departBord(5, 390)).toBe('gauche');
    expect(departBord(380, 390)).toBe('droite');
    expect(departBord(200, 390)).toBeNull();
  });
  it('ouvre et ferme les panneaux', () => {
    const base = { sens: null, bord: null, depuisVolet: false, depuisChat: false, voletOuvert: false, chatOuvert: false } as const;
    expect(actionBalayage({ ...base, sens: 'droite', bord: 'gauche' })).toBe('volet-ouvrir');
    expect(actionBalayage({ ...base, sens: 'gauche', bord: 'droite' })).toBe('chat-ouvrir');
    expect(actionBalayage({ ...base, sens: 'gauche', depuisVolet: true, voletOuvert: true })).toBe('volet-fermer');
    expect(actionBalayage({ ...base, sens: 'droite', depuisChat: true, chatOuvert: true })).toBe('chat-fermer');
    expect(actionBalayage({ ...base, sens: 'droite', bord: 'gauche', voletOuvert: true })).toBeNull(); // déjà ouvert
    expect(actionBalayage({ ...base, sens: 'gauche' })).toBeNull(); // balayage au milieu de la table
  });
});
