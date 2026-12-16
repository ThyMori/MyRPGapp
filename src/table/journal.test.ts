// Tests du journal des jets.
import { describe, expect, it } from 'vitest';
import { MAX_JETS, ajouterJet, bornerModif, nettoyerJournal, texteModif, type Jet } from './journal';

const jet = (n: number): Jet => ({ t: n, texte: 'd20', detail: String(n), total: n });

describe('journal des jets', () => {
  it('garde les jets les plus récents', () => {
    let l: Jet[] = [];
    for (let i = 0; i < MAX_JETS + 5; i++) l = ajouterJet(l, jet(i));
    expect(l).toHaveLength(MAX_JETS);
    expect(l[l.length - 1].total).toBe(MAX_JETS + 4);
  });
  it('nettoie une liste abîmée', () => {
    expect(nettoyerJournal('x')).toEqual([]);
    expect(nettoyerJournal([null, { texte: 'd6' }, { texte: 'd6', total: 4 }])).toEqual([{ t: 0, texte: 'd6', detail: '', total: 4 }]);
  });
  it('écrit et borne le modificateur', () => {
    expect(texteModif(0)).toBe('');
    expect(texteModif(3)).toBe(' + 3');
    expect(texteModif(-2)).toBe(' − 2');
    expect(bornerModif(500)).toBe(99);
    expect(bornerModif(NaN)).toBe(0);
  });
});
