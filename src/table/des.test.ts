// Tests des dés de la table de jeu.
import { describe, expect, it } from 'vitest'; // outils de test
import { seqRng } from '../rules/rng'; // faux tirage
import { MAX_DES, lireDeTable, modifierChoix, nettoyerChoix, nombreDeDes, planDe3d, resumer, tirer } from './des'; // fonctions testées

describe('choix de dés', () => {
  it('compte et plafonne', () => {
    let c = modifierChoix({}, 'd6', 3); // 3d6
    c = modifierChoix(c, 'd12', 1); // + d12
    expect(nombreDeDes(c)).toBe(4);
    c = modifierChoix(c, 'd6', -10); // retire tout
    expect(c.d6).toBeUndefined();
    expect(nombreDeDes(modifierChoix({ d8: MAX_DES }, 'd4', 5))).toBe(MAX_DES); // plafond
  });
  it('nettoie un choix abîmé', () => {
    expect(nettoyerChoix({ d6: 2, d99: 4, d8: -1, d20: 'x', d4: 1.5 })).toEqual({ d6: 2 });
    expect(nombreDeDes(nettoyerChoix({ d6: 50 }))).toBe(MAX_DES);
    expect(nettoyerChoix(null)).toEqual({});
  });
});

describe('tirage', () => {
  it('tire dans l\'ordre des types et donne 1 à n', () => {
    const des = tirer({ d6: 2, d20: 1 }, seqRng([0, 5, 19]));
    expect(des.map((d) => [d.type, d.valeur])).toEqual([['d6', 1], ['d6', 6], ['d20', 20]]);
  });
  it('d12 de l\'Anneau : Œil vaut 0, Gandalf vaut 12', () => {
    const des = tirer({ d12t: 3 }, seqRng([10, 11, 4]));
    expect(des.map((d) => d.face)).toEqual(['eye', 'gandalf', 5]);
    expect(resumer(des).total).toBe(17);
  });
});

describe('scène 3D', () => {
  it('d100 = deux d10, d10 : 10 s\'écrit 0', () => {
    const p = planDe3d([{ type: 'd100', valeur: 42 }, { type: 'd10', valeur: 10 }, { type: 'd6s', valeur: 6 }, { type: 'd4', valeur: 3 }]);
    expect(p.kinds).toEqual(['tens', 'units', 'units', 'success', 'd4']);
    expect(p.faces).toEqual([4, 2, 0, 6, 3]);
  });
});

describe('résumé', () => {
  it('groupe par type et compte les 6', () => {
    const r = resumer(tirer({ d6: 3, d6s: 2 }, seqRng([3, 1, 4, 5, 0])));
    expect(r.lignes).toEqual(['3d6 : 4 + 2 + 5 = 11', '2d6★ : 6 + 1 = 7']);
    expect(r.total).toBe(18);
    expect(r.six).toBe(1);
    expect(r.jet).toBe('3d6=4,2,5 2d6★=6,1 = 18 ; 1 six');
  });
  it('pas de 6 compté sans d6 à symbole', () => {
    expect(resumer(tirer({ d6: 1 }, seqRng([5]))).six).toBeNull();
  });
});

describe('dés réels', () => {
  it('refuse hors bornes', () => {
    expect(lireDeTable('d6', '7')).toBeNull();
    expect(lireDeTable('d6', '0')).toBeNull();
    expect(lireDeTable('d100', '100')?.valeur).toBe(100);
    expect(lireDeTable('d6', 'a')).toBeNull();
  });
  it('lit Œil et Gandalf', () => {
    expect(lireDeTable('d12t', 'O')?.face).toBe('eye');
    expect(lireDeTable('d12t', 'g')?.valeur).toBe(12);
    expect(lireDeTable('d12t', '11')).toBeNull();
  });
});
