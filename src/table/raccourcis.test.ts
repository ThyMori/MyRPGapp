// Tests de la barre de raccourcis.
import { describe, expect, it } from 'vitest';
import { NB_RACCOURCIS, lireJetPret, nettoyerRaccourcis } from './raccourcis';

describe('jets prêts', () => {
  it('lit un d20 avec modificateur', () => {
    const j = lireJetPret('d20+3');
    expect(j?.choix).toEqual({ d20: 1 });
    expect(j?.modif).toBe(3);
    expect(j?.texte).toBe('d20 + 3');
  });
  it('lit plusieurs groupes et un moins typographique', () => {
    const j = lireJetPret('2D6 + d8 − 1');
    expect(j?.choix).toEqual({ d6: 2, d8: 1 });
    expect(j?.modif).toBe(-1);
    expect(j?.texte).toBe('2d6 + d8 − 1');
  });
  it('refuse ce qui n’est pas un jet', () => {
    for (const t of ['', '12', 'd7', 'abc', '-d6', '21d6', 'd6*2']) expect(lireJetPret(t)).toBeNull();
  });
  it('nettoie la liste enregistrée', () => {
    const l = nettoyerRaccourcis(['d20+2', 'zzz', 5]);
    expect(l).toHaveLength(NB_RACCOURCIS);
    expect(l[0]).toBe('d20 + 2');
    expect(l[1]).toBe('');
  });
});
