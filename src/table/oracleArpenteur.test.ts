// Tests de l'oracle Oui/Non du mode Arpenteur.
import { describe, expect, it } from 'vitest';
import { analyserLigne } from './lonelog';
import { lignesOuiNon, probabiliteSure, repondreOuiNon } from './oracleArpenteur';

describe('table d\'Assertion', () => {
  it('lit les seuils de chaque probabilité', () => {
    expect(repondreOuiNon(1, 'certaine').oui).toBe(true);
    expect(repondreOuiNon(3, 'vraisemblable').oui).toBe(false);
    expect(repondreOuiNon(4, 'vraisemblable').oui).toBe(true);
    expect(repondreOuiNon(5, 'moyenne').oui).toBe(false);
    expect(repondreOuiNon(6, 'moyenne').oui).toBe(true);
    expect(repondreOuiNon(7, 'incertaine').oui).toBe(false);
    expect(repondreOuiNon(8, 'incertaine').oui).toBe(true);
    expect(repondreOuiNon(9, 'impensable').oui).toBe(false);
    expect(repondreOuiNon(10, 'impensable').oui).toBe(true);
  });
  it('la rune de Gandalf dit toujours oui, l\'Œil toujours non, avec une conséquence extrême', () => {
    for (const p of ['certaine', 'vraisemblable', 'moyenne', 'incertaine', 'impensable'] as const) {
      expect(repondreOuiNon(12, p)).toMatchObject({ oui: true, extreme: true, texte: 'Oui, et...' });
      expect(repondreOuiNon(11, p)).toMatchObject({ oui: false, extreme: true, texte: 'Non, et...' });
    }
  });
  it('une réponse ordinaire n\'est pas extrême et son détail dit ce qui a été tiré', () => {
    const r = repondreOuiNon(8, 'incertaine');
    expect(r).toMatchObject({ oui: true, extreme: false, texte: 'Oui' });
    expect(r.detail).toBe('d12=8, incertaine ≥8');
    expect(repondreOuiNon(12, 'incertaine').detail).toBe('d12=Gandalf, incertaine ≥8, conséquence extrême ou rebondissement');
    expect(repondreOuiNon(NaN, 'moyenne').oui).toBe(false); // valeur absurde : face 1
  });
});

describe('lignes Lonelog de l\'oracle', () => {
  it('écrit une question et sa réponse, relues par le parseur', () => {
    const l = lignesOuiNon('Est-ce que je vois quelqu\'un que je connais', 12, 'incertaine');
    expect(l).toEqual(['? Est-ce que je vois quelqu\'un que je connais ?', '-> Oui, et... (d12=Gandalf, incertaine ≥8, conséquence extrême ou rebondissement)']);
    expect(analyserLigne(l![0]).type).toBe('question');
    expect(analyserLigne(l![1])).toMatchObject({ type: 'resultat', ton: 'ok' });
    expect(analyserLigne(lignesOuiNon('Ouvert ?', 2, 'moyenne')![1])).toMatchObject({ type: 'resultat', ton: 'ko' });
  });
  it('accepte un « ? » déjà saisi, nettoie les blancs, refuse une question vide', () => {
    expect(lignesOuiNon('?  Le pont tient-il ?  ', 6, 'moyenne')![0]).toBe('? Le pont tient-il ?');
    expect(lignesOuiNon('   ', 6, 'moyenne')).toBeNull();
    expect(lignesOuiNon('?', 6, 'moyenne')).toBeNull();
  });
  it('lit une probabilité sûre', () => {
    expect(probabiliteSure('incertaine')).toBe('incertaine');
    expect(probabiliteSure('zzz')).toBe('moyenne');
    expect(probabiliteSure(undefined)).toBe('moyenne');
  });
});
