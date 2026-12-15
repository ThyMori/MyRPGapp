// Tests des préférences.
import { describe, expect, it } from 'vitest'; // outils de test
import { sanitizeDiceMode, sanitizeDiceStyle, sanitizeSound, sanitizeVolume, volumeSuivant } from './prefs'; // fonctions testées

describe('préférences', () => {
  it('thème des dés : noir par défaut, anciens réglages reconnus', () => {
    expect(sanitizeDiceStyle('white')).toBe('blanc'); // ancien blanc
    expect(sanitizeDiceStyle('black')).toBe('noir'); // ancien noir
    expect(sanitizeDiceStyle('verre')).toBe('verre'); // thème
    for (const v of [undefined, null, 3, 'rouge', {}]) expect(sanitizeDiceStyle(v)).toBe('noir'); // le reste donne noir
  });
  it('son : activé sauf si exactement false', () => {
    expect(sanitizeSound(false)).toBe(false); // coupé
    for (const v of [true, undefined, null, 0, 'non']) expect(sanitizeSound(v)).toBe(true); // le reste garde le son
  });
  it('mode des dés : l’application sauf si « irl »', () => {
    expect(sanitizeDiceMode('irl')).toBe('irl'); // dés réels
    for (const v of ['app', undefined, null, 1, 'autre']) expect(sanitizeDiceMode(v)).toBe('app'); // le reste : l'application
  });
  it('volume : 80 % par défaut, niveau le plus proche, tour complet', () => {
    expect(sanitizeVolume(undefined)).toBe(0.8);
    expect(sanitizeVolume(0.3)).toBe(0.25);
    expect(sanitizeVolume(7)).toBe(1);
    expect(volumeSuivant(1)).toBe(0.8);
    expect(volumeSuivant(0.25)).toBe(1);
  });
});
