// Tests de la boîte « Modifier ».
import { describe, expect, it } from 'vitest'; // outils de test
import { MAX_DES, MODIF_MAX, modifSur, nettoyerEtatDes, resumer, reglagesDepart, texteModif, texteModifDes } from './des'; // dés
import { ajusterModif, ajusterModifDes, appliquerModifDes, basculerMode, tirerAvecMode } from './modif'; // fonctions testées
import { creerJet, nettoyerJets } from './jets'; // jets

const suite = (...v: number[]) => { let i = 0; return () => v[i++ % v.length]; }; // hasard fixé

describe('modificateur', () => {
  it('ajoute des pas et reste borné', () => {
    expect(ajusterModif(0, 5)).toBe(5); expect(ajusterModif(3, -5)).toBe(-2); expect(ajusterModif(MODIF_MAX, 5)).toBe(MODIF_MAX); expect(ajusterModif(-MODIF_MAX, -2)).toBe(-MODIF_MAX);
  });
  it('écrit le modificateur', () => { expect(texteModif(2)).toBe('+2'); expect(texteModif(-5)).toBe('−5'); expect(texteModif(0)).toBe('0'); });
  it('nettoie un modificateur absurde', () => { expect(modifSur('x')).toBe(0); expect(modifSur(NaN)).toBe(0); expect(modifSur(5000)).toBe(MODIF_MAX); expect(modifSur(2.6)).toBe(3); });
  it('bascule ADV / DIS', () => {
    expect(basculerMode('normal', 'adv')).toBe('adv'); expect(basculerMode('adv', 'adv')).toBe('normal'); expect(basculerMode('adv', 'dis')).toBe('dis');
  });
  it("garde l'état dans la sauvegarde", () => {
    expect(nettoyerEtatDes({ modif: -5, mode: 'dis' })).toMatchObject({ modif: -5, mode: 'dis' });
    expect(nettoyerEtatDes({ modif: 'a', mode: 'zzz' })).toMatchObject({ modif: 0, mode: 'normal' });
  });
});

describe('avantage et désavantage', () => {
  const reg = reglagesDepart();
  it("avantage : jette deux dés, garde le meilleur, écarte l'autre", () => {
    // d20 : le hasard 0,1 donne 3 ; 0,9 donne 19
    const { des } = tirerAvecMode({ d20: 1 }, reg, 'adv', suite(0.1, 0.9));
    expect(des).toHaveLength(2); expect(des.filter((d) => d.ecarte)).toHaveLength(1);
    expect(des.find((d) => !d.ecarte)?.valeur).toBe(19); expect(des.find((d) => d.ecarte)?.valeur).toBe(3);
    expect(resumer(des).total).toBe(19);
  });
  it('désavantage : garde le moins bon', () => {
    const { des } = tirerAvecMode({ d20: 1 }, reg, 'dis', suite(0.9, 0.1));
    expect(des.find((d) => !d.ecarte)?.valeur).toBe(3);
  });
  it('égalité : un seul dé est écarté', () => {
    const { des } = tirerAvecMode({ d6: 1 }, reg, 'adv', suite(0.5, 0.5));
    expect(des.filter((d) => d.ecarte)).toHaveLength(1);
  });
  it('plusieurs dés : chaque dé est jeté deux fois, dans le plafond', () => {
    const r = tirerAvecMode({ d6: 3 }, reg, 'adv', Math.random);
    expect(r.des).toHaveLength(6); expect(r.reduit).toBe(false);
    const g = tirerAvecMode({ d6: 20 }, reg, 'dis', Math.random);
    expect(g.des).toHaveLength(MAX_DES); expect(g.reduit).toBe(true); expect(g.des.filter((d) => d.ecarte)).toHaveLength(MAX_DES / 2);
  });
  it('mode normal : rien ne change', () => {
    const { des, reduit } = tirerAvecMode({ d6: 2 }, reg, 'normal', Math.random);
    expect(des).toHaveLength(2); expect(reduit).toBe(false); expect(des.some((d) => d.ecarte)).toBe(false);
  });
  it('le résumé indique les dés écartés et ajoute le modificateur', () => {
    const { des } = tirerAvecMode({ d20: 1 }, reg, 'adv', suite(0.1, 0.9));
    const r = resumer(des, 2, 'adv');
    expect(r.total).toBe(21); expect(r.lignes.join('|')).toContain('écarté : 3'); expect(r.lignes[0]).toContain('Avantage'); expect(r.lignes.at(-1)).toBe('Modificateur : +2');
  });
  it('un jet garde modificateur, mode et dés écartés au stockage', () => {
    const { des } = tirerAvecMode({ d20: 1 }, reg, 'adv', suite(0.1, 0.9));
    const j = creerJet('a', { x: 0, y: 0 }, 40, 'resine', 'noir', des, 1, 0, Math.random, -2, 'adv');
    const [r] = nettoyerJets(JSON.parse(JSON.stringify([j])));
    expect(r.modif).toBe(-2); expect(r.mode).toBe('adv'); expect(r.des.filter((d) => d.ecarte)).toHaveLength(1);
    expect(nettoyerJets([{ ...j, modif: 'x', mode: 'zz' }])[0]).toMatchObject({ modif: 0, mode: 'normal' });
  });
});

describe('modificateur de dés (+1D, −2D…)', () => {
  it('ajoute des dés du type le plus nombreux', () => {
    expect(appliquerModifDes({ d20: 1 }, 2)).toEqual({ d20: 3 });
    expect(appliquerModifDes({ d6: 2, d8: 1 }, 1)).toEqual({ d6: 3, d8: 1 });
  });
  it('retire des dés mais en garde toujours un', () => {
    expect(appliquerModifDes({ d20: 1 }, -2)).toEqual({ d20: 1 });
    expect(appliquerModifDes({ d6: 3 }, -2)).toEqual({ d6: 1 });
    expect(appliquerModifDes({ d6: 2, d8: 1 }, -5)).toEqual({ d8: 1 });
  });
  it('ne dépasse pas MAX_DES et le texte est lisible', () => {
    expect(appliquerModifDes({ d6: MAX_DES }, 3)).toEqual({ d6: MAX_DES });
    expect(texteModifDes(1)).toBe('+1D'); expect(texteModifDes(-2)).toBe('−2D'); expect(texteModifDes(0)).toBe('0');
    expect(ajusterModifDes(9, 2)).toBe(10); expect(nettoyerEtatDes({ modifDes: 'x' }).modifDes).toBe(0);
  });
});
