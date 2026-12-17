// Tests du total de la table.
import { describe, expect, it } from 'vitest'; // outils de test
import { creerJet } from './jets'; // jets
import { resumerTable } from './totalTable'; // fonction testée
import { reglagesDepart, tirerUn } from './des'; // dés

const jet = (id: string, valeurs: number[], modif = 0): ReturnType<typeof creerJet> =>
  creerJet(id, { x: 0, y: 0 }, 40, 'resine', 'noir', valeurs.map((v) => ({ ...tirerUn('d20', () => 0), face: v, valeur: v })), 1, 0, () => 0.5, modif);

describe('total de la table', () => {
  it('additionne tous les jets posés', () => {
    const t = resumerTable([jet('a', [10, 5]), jet('b', [7], 2)]);
    expect(t.jets.map((l) => l.total)).toEqual([15, 9]); expect(t.total).toBe(24);
  });
  it('une table vide vaut 0', () => { expect(resumerTable([])).toEqual({ jets: [], total: 0 }); });
  it("ignore les jets exclus (qui roulent ou qu'on efface)", () => {
    const t = resumerTable([jet('a', [10]), jet('b', [7])], new Set(['b']));
    expect(t.total).toBe(10); expect(t.jets).toHaveLength(1);
  });
  it('ne compte pas les dés écartés et écrit le modificateur', () => {
    const j = jet('a', [19, 13], 7); j.des[1] = { ...j.des[1], ecarte: true }; j.mode = 'adv';
    const t = resumerTable([j]);
    expect(t.total).toBe(26); expect(t.jets[0].texte).toContain('Avantage'); expect(t.jets[0].texte).toContain('écarté : 13'); expect(t.jets[0].texte).toContain('modificateur +7');
    void reglagesDepart;
  });
});
