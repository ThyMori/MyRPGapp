// Tests de la ligne « d: » du chat.
import { describe, expect, it } from 'vitest';
import { analyserLigneDes, preparerJet, trouverCompetence, type AnalyseDes, type ContexteDes } from './ligneDes';
import { reglagesDepart } from './des';
import { ficheVierge } from '../pj/anneau';

// Hasard déterministe : suite fixe de valeurs.
function suite(...v: number[]): () => number { let i = 0; return () => v[i++ % v.length]; }
const ctx = (rng = suite(0.5), extra: Partial<ContexteDes> = {}): ContexteDes => ({ rng, reglages: reglagesDepart(), ...extra });
const ok = (t: string): AnalyseDes => { const a = analyserLigneDes(t); if ('erreur' in a) throw new Error(a.erreur); return a; };

describe('lecture de la ligne d:', () => {
  it('lit 1d12+2d6', () => {
    const a = ok('1d12+2d6');
    expect(a.groupes).toEqual([{ n: 1, faces: 12, mode: 'normal' }, { n: 2, faces: 6, mode: 'normal' }]);
    expect(a.nom).toBe('');
  });
  it('lit fav et defav collés à un groupe', () => {
    const a = ok('1d12fav+2d6defav');
    expect(a.groupes.map((g) => g.mode)).toEqual(['adv', 'dis']);
  });
  it('un nom seul est une compétence', () => {
    const a = ok('voyage');
    expect(a.nom).toBe('voyage'); expect(a.groupes).toEqual([]);
  });
  it('Discrétion n\'est pas un dé', () => { expect(ok('Discrétion').nom).toBe('Discrétion'); });
  it('+1D, +1d6, +1D6 et -1d sont des dés en plus ou en moins', () => {
    expect(ok('Intimidation +1D').bonusDes).toBe(1);
    expect(ok('Intimidation +1d6').bonusDes).toBe(1);
    expect(ok('Intimidation +1D6').bonusDes).toBe(1);
    expect(ok('Intimidation -1d').bonusDes).toBe(-1);
    expect(ok('Intimidation +2D').bonusDes).toBe(2);
  });
  it('points, fav et defav seuls', () => {
    const a = ok('Intimidation +2 fav');
    expect(a.modif).toBe(2); expect(a.mode).toBe('adv'); expect(a.nom).toBe('Intimidation');
    expect(ok('Intimidation defav').mode).toBe('dis');
    expect(ok('Intimidation fav defav').mode).toBe('normal');
    expect(ok('Intimidation -1').modif).toBe(-1);
  });
  it('dés écrits après un nom : forcés', () => {
    const a = ok('Discrétion 1D12+3D6');
    expect(a.nom).toBe('Discrétion');
    expect(a.groupes).toEqual([{ n: 1, faces: 12, mode: 'normal' }, { n: 3, faces: 6, mode: 'normal' }]);
    expect(a.bonusDes).toBe(0);
  });
  it('résultat donné', () => {
    const a = ok('arc =14'); expect(a.direct).toBe(14); expect(a.nom).toBe('arc');
    expect(ok('1d20 = -3').direct).toBe(-3);
  });
  it('lignes absurdes', () => {
    expect('erreur' in analyserLigneDes('')).toBe(true);
    expect('erreur' in analyserLigneDes('=14')).toBe(true);
    expect('erreur' in analyserLigneDes('99d6')).toBe(true);
    expect('erreur' in analyserLigneDes('1d6-1d4')).toBe(true);
  });
});

describe('trouver une compétence', () => {
  it('sans accent, sans majuscule, pluriel, début de nom', () => {
    expect(trouverCompetence('voyage')).toMatchObject({ id: 'voyage' });
    expect(trouverCompetence('ARC')).toMatchObject({ id: 'arcs' });
    expect(trouverCompetence('epee')).toMatchObject({ id: 'epees' });
    expect(trouverCompetence('persu')).toMatchObject({ id: 'persuasion' });
    expect(trouverCompetence('zzz')).toBeNull();
  });
});

describe('préparer le jet', () => {
  it('jet libre : somme et modificateur', () => {
    const r = preparerJet(ok('2d6+3'), ctx(suite(0.99, 0.0)));
    if ('erreur' in r) throw new Error(r.erreur);
    expect(r.des.map((d) => d.valeur)).toEqual([6, 1]);
    expect(r.total).toBe(10);
    expect(r.pastilles).toHaveLength(2);
  });
  it('favorisé : deux dés par dé, un écarté', () => {
    const r = preparerJet(ok('1d12fav'), ctx(suite(0.0, 0.99)));
    if ('erreur' in r) throw new Error(r.erreur);
    expect(r.des).toHaveLength(2); expect(r.total).toBe(12);
    expect(r.lignes.join(' ')).toContain('favorisé');
  });
  it('defav garde le moins bon', () => {
    const r = preparerJet(ok('1d20 defav'), ctx(suite(0.0, 0.99)));
    if ('erreur' in r) throw new Error(r.erreur);
    expect(r.total).toBe(1);
  });
  it('refuse un D7', () => { expect('erreur' in preparerJet(ok('1d7'), ctx())).toBe(true); });
  it('trop de dés', () => { expect('erreur' in preparerJet(ok('15d6fav'), ctx())).toBe(true); });
  it('résultat donné libre', () => {
    const r = preparerJet(ok('1d20 =17'), ctx());
    if ('erreur' in r) throw new Error(r.erreur);
    expect(r.des).toEqual([]); expect(r.total).toBe(17);
  });
  it('compétence sans fiche : erreur claire', () => {
    const r = preparerJet(ok('voyage'), ctx());
    expect('erreur' in r && r.erreur).toContain('personnage');
  });
  it('nom hors fiche : lancé comme une compétence libre, sans verdict', () => {
    const r = preparerJet(ok('Intimidation +2D'), ctx(suite(0.5)));
    if ('erreur' in r) throw new Error(r.erreur);
    expect(r.des.map((d) => d.type)).toEqual(['d12a', 'd6s', 'd6s']);
    expect(r.verdict).toBeUndefined(); expect(r.lignes[0]).toBe('Intimidation');
  });
  it('compétence : dé du Destin + dés de Maîtrise selon le rang', () => {
    const fiche = ficheVierge('a', 'Frodo', 0); fiche.competences.voyage = { rang: 2, favorite: false };
    const r = preparerJet(ok('voyage'), ctx(suite(0.5), { fiche }));
    if ('erreur' in r) throw new Error(r.erreur);
    expect(r.des.map((d) => d.type)).toEqual(['d12a', 'd6s', 'd6s']);
    expect(r.verdict).toBeDefined();
  });
  it('+1D ajoute un dé de Maîtrise, fav ajoute un dé du Destin écarté', () => {
    const fiche = ficheVierge('a', 'Frodo', 0); fiche.competences.voyage = { rang: 1, favorite: false };
    const r = preparerJet(ok('voyage +1D fav'), ctx(suite(0.5), { fiche }));
    if ('erreur' in r) throw new Error(r.erreur);
    expect(r.des.filter((d) => d.type === 'd6s')).toHaveLength(2);
    expect(r.des.filter((d) => d.type === 'd12a')).toHaveLength(2);
  });
  it('dés forcés : le rang vient des D6 écrits', () => {
    const fiche = ficheVierge('a', 'Frodo', 0);
    const r = preparerJet(ok('discretion 1D12+3D6'), ctx(suite(0.5), { fiche }));
    if ('erreur' in r) throw new Error(r.erreur);
    expect(r.des.filter((d) => d.type === 'd6s')).toHaveLength(3);
  });
  it('compétence avec résultat donné : verdict contre le SR', () => {
    const fiche = ficheVierge('a', 'Frodo', 0);
    const bon = preparerJet(ok('arc =99'), ctx(suite(0.5), { fiche }));
    const mauvais = preparerJet(ok('arc =1'), ctx(suite(0.5), { fiche }));
    if ('erreur' in bon || 'erreur' in mauvais) throw new Error('erreur');
    expect(bon.verdict?.ok).toBe(true); expect(mauvais.verdict?.ok).toBe(false); expect(bon.des).toEqual([]);
  });
  it('résultat donné sans fiche : écrit tel quel, sans erreur', () => {
    const r = preparerJet(ok('arc =14'), ctx());
    if ('erreur' in r) throw new Error(r.erreur);
    expect(r.total).toBe(14); expect(r.lignes[0]).toBe('arc'); expect(r.verdict).toBeUndefined();
  });
  it('dés de position de combat ajoutés', () => {
    const fiche = ficheVierge('a', 'Frodo', 0); fiche.combat.arcs = 1;
    const r = preparerJet(ok('arcs'), ctx(suite(0.5), { fiche, position: () => ({ des: 1, notes: ['Position avancée : +1d'] }) }));
    if ('erreur' in r) throw new Error(r.erreur);
    expect(r.des.filter((d) => d.type === 'd6s')).toHaveLength(2);
    expect(r.lignes.join(' ')).toContain('Position avancée');
  });
});
