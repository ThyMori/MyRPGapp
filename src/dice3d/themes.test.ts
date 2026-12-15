// Tests des thèmes de dés.
import { describe, expect, it } from 'vitest'; // outils de test
import { THEMES, THEME_DEFAUT, sanitizeTheme, themeDe } from './themes'; // fonctions testées

describe('thèmes de dés', () => {
  it('identifiants uniques, réglages dans les bornes', () => {
    expect(new Set(THEMES.map((t) => t.id)).size).toBe(THEMES.length);
    for (const t of THEMES) {
      for (const v of [t.rugosite, t.metal, t.opacite, t.vernis]) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
      expect(t.opacite).toBeGreaterThan(0.2); // jamais invisible
      expect(t.reflets).toBeGreaterThanOrEqual(0);
    }
  });
  it('reconnaît les anciens réglages et refuse le reste', () => {
    expect(sanitizeTheme('black')).toBe('noir');
    expect(sanitizeTheme('white')).toBe('blanc');
    expect(sanitizeTheme('verre')).toBe('verre');
    for (const v of [undefined, null, 3, 'rouge', {}]) expect(sanitizeTheme(v)).toBe(THEME_DEFAUT);
    expect(themeDe('zzz').id).toBe(THEME_DEFAUT);
  });
});
