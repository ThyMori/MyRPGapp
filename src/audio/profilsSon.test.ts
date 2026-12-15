// Tests des sonorités de thèmes.
import { describe, expect, it } from 'vitest'; // outils de test
import { THEMES } from '../dice3d/themes'; // thèmes
import { CHOC, ECHANTILLONS, PROFILS, TOUS_LES_SONS, chocsRetenus, choisirRoulement, niveauLancer } from './profilsSon'; // fonctions testées

describe('sonorités des thèmes', () => {
  it('chaque thème a un profil dont les réglages sont raisonnables', () => {
    for (const t of THEMES) {
      const p = PROFILS[t.son];
      expect(p).toBeDefined();
      expect(p.vitesse[0]).toBeLessThanOrEqual(p.vitesse[1]);
      expect(p.vitesse[0]).toBeGreaterThan(0.4);
      expect(p.vitesse[1]).toBeLessThan(2);
      expect(p.melange).toBeGreaterThanOrEqual(0);
      expect(p.melange).toBeLessThanOrEqual(1);
    }
  });
  it('choisit toujours un enregistrement du groupe', () => {
    for (const r of [0, 0.5, 0.999999]) expect(ECHANTILLONS.dur as readonly string[]).toContain(choisirRoulement(PROFILS.verre, () => r));
    expect(TOUS_LES_SONS).toContain(CHOC);
  });
  it('garde les chocs les plus forts, dans l\'ordre du temps', () => {
    const r = chocsRetenus([{ at: 0.1, strength: 0.2 }, { at: 0.5, strength: 0.9 }, { at: 0.3, strength: 0.6 }], 2);
    expect(r.map((e) => e.at)).toEqual([0.3, 0.5]);
  });
  it('baisse le niveau avec le nombre de dés et suit le volume', () => {
    expect(niveauLancer(20, 1)).toBeLessThan(niveauLancer(1, 1));
    expect(niveauLancer(1, 0)).toBe(0);
    expect(niveauLancer(1, 5)).toBe(niveauLancer(1, 1));
  });
});
