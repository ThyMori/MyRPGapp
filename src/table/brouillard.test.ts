// Tests du brouillard de guerre : traits, plafonds, nettoyage.
import { describe, expect, it } from 'vitest'; // outils de test
import {
  POINTS_MAX, RAYON_MAX, TRAITS_MAX, ajouterTrait, annulerDernier, brouillardVide, estVide, majDernierTrait, nettoyerBrouillard, nouveauTrait,
  prolongerTrait, toutCacher, toutReveler,
} from './brouillard'; // fonctions testées
import { nettoyerObjets, poserCarte } from './objets'; // les objets portent le brouillard

describe('traits', () => {
  it('un trait neuf est borné', () => {
    const t = nouveauTrait('cacher', 5, -2, 3); // rayon et point absurdes
    expect(t.r).toBe(RAYON_MAX); expect(t.p).toEqual([0, 1]); // ramenés dans les limites
  });
  it('ignore un point trop proche du précédent', () => {
    const t = nouveauTrait('cacher', 0.1, 0.5, 0.5); // un point
    expect(prolongerTrait(t, 0.501, 0.5).p.length).toBe(2); // trop près
    expect(prolongerTrait(t, 0.6, 0.5).p).toEqual([0.5, 0.5, 0.6, 0.5]); // assez loin
  });
  it('plafonne les points et les traits', () => {
    let t = nouveauTrait('cacher', 0.002, 0, 0); // petit rayon
    for (let i = 1; i < POINTS_MAX + 50; i++) t = prolongerTrait(t, (i % 2) * 0.5, (i % 3) * 0.3); // beaucoup de points
    expect(t.p.length).toBeLessThanOrEqual(POINTS_MAX * 2); // plafond
    let b = brouillardVide(); // départ
    for (let i = 0; i < TRAITS_MAX; i++) b = ajouterTrait(b, nouveauTrait('cacher', 0.05, 0.1, 0.1))!; // plein
    expect(ajouterTrait(b, nouveauTrait('cacher', 0.05, 0.1, 0.1))).toBeNull(); // refusé
  });
  it('le dernier trait grandit pendant le dessin', () => {
    const t1 = nouveauTrait('cacher', 0.05, 0.1, 0.1); // premier point
    const b1 = majDernierTrait(undefined, t1, false)!; // trait ajouté
    const b2 = majDernierTrait(b1, prolongerTrait(t1, 0.4, 0.4), true)!; // trait prolongé
    expect(b2.traits.length).toBe(1); expect(b2.traits[0].p.length).toBe(4); // toujours un seul trait
  });
  it('annule le dernier trait', () => {
    const b = ajouterTrait(ajouterTrait(undefined, nouveauTrait('cacher', 0.05, 0, 0))!, nouveauTrait('reveler', 0.05, 1, 1))!; // deux traits
    expect(annulerDernier(b).traits.length).toBe(1); expect(annulerDernier(undefined).traits).toEqual([]); // un de moins, sans erreur
  });
});

describe('états', () => {
  it('tout cacher / tout révéler', () => {
    expect(toutCacher()).toEqual({ base: 'cache', traits: [] }); expect(estVide(toutCacher())).toBe(false); // noir complet
    expect(estVide(toutReveler())).toBe(true); expect(estVide(undefined)).toBe(true); // rien de caché
    expect(estVide({ base: 'clair', traits: [nouveauTrait('reveler', 0.1, 0.5, 0.5)] })).toBe(true); // révéler du clair ne cache rien
    expect(estVide({ base: 'clair', traits: [nouveauTrait('cacher', 0.1, 0.5, 0.5)] })).toBe(false); // un trait noir
  });
});

describe('nettoyage', () => {
  it("ne garde que ce qui est lisible", () => {
    const b = nettoyerBrouillard({ base: 'cache', traits: [{ m: 'cacher', r: 0.1, p: [0.1, 0.2, 'x', 3, 2, 2, 0.3] }, { m: 'autre', r: 1, p: [0, 0] }, 'x', { m: 'reveler', r: -1, p: [0.5] }] }); // données abîmées
    expect(b?.base).toBe('cache'); expect(b?.traits.length).toBe(1); // un seul trait valide
    expect(b?.traits[0].p).toEqual([0.1, 0.2, 1, 1]); // le point « x » saute, les autres sont bornés
  });
  it('rend undefined pour un brouillard sans effet ou illisible', () => {
    expect(nettoyerBrouillard(null)).toBeUndefined(); expect(nettoyerBrouillard({ base: 'clair', traits: [] })).toBeUndefined(); // rien à garder
  });
  it('est gardé par les cartes posées (avec le drapeau « envoyée »)', () => {
    const o = { ...poserCarte([], 'o1', { carteId: 'c', imageId: 'i', nom: 'Carte', w: 100, h: 100 }, { x: 0, y: 0 }, 1000)[0], brouillard: toutCacher(), joueur: true }; // carte avec brouillard
    const [n] = nettoyerObjets(JSON.parse(JSON.stringify([o]))); // aller-retour par le stockage
    expect(n.brouillard).toEqual(toutCacher()); expect(n.joueur).toBe(true); // conservés
    const [s] = nettoyerObjets([{ ...o, brouillard: { base: 'clair', traits: [] }, joueur: 'oui' }]); // sans effet / mal formé
    expect(s.brouillard).toBeUndefined(); expect(s.joueur).toBeUndefined(); // oubliés
  });
});
