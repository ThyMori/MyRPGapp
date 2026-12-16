// Tests des règles de création de L'Anneau Unique et de la liste des fiches.
import { describe, expect, it } from 'vitest'; // outils de test
import { ajouterFiche, chargeAttirail, dupliquerFiche, ficheVierge, nettoyerFiche, nettoyerPj, remplacerFiche, renommerFiche, supprimerFiche } from './anneau'; // fiche et liste
import { ARMES, CULTURES, VOCATIONS, armePermise } from './anneauDonnees'; // données

describe('données', () => {
  it('chaque set d’attributs vaut 14 points', () => {
    for (const c of CULTURES) for (const s of c.attributs) expect(s[0] + s[1] + s[2]).toBe(14); // règle de l'ensemble des sets
  });
  it('chaque culture couvre les 18 compétences et propose deux favorites valides', () => {
    for (const c of CULTURES) { expect(Object.keys(c.rangs)).toHaveLength(18); for (const f of c.favorites) expect(c.rangs[f]).toBeDefined(); expect(c.particularites).toHaveLength(8); }
  });
  it('6 vocations de 3 favorites', () => { expect(VOCATIONS).toHaveLength(6); for (const v of VOCATIONS) expect(v.favorites).toHaveLength(3); });
  it('limites d’armes', () => {
    expect(armePermise('hobbit', 'epee_longue')).toBe(false); // trop longue
    expect(armePermise('hobbit', 'epee_courte')).toBe(true);
    expect(armePermise('nain', 'grande_lance')).toBe(false);
    expect(armePermise('bardide', 'grand_arc')).toBe(true);
    expect(ARMES.length).toBeGreaterThan(8);
  });
});

describe('charge', () => {
  it('charge : les Nains divisent l’armure par deux', () => {
    const f = ficheVierge('n', 'Nain', 0); f.culture = 'Nains du Peuple de Durin'; f.armure.charge = '9'; f.casque.charge = '4'; f.bouclier.charge = '4'; f.armes[0] = { nom: 'Hache', degats: '5', blessure: '18', charge: '2', notes: '' };
    expect(chargeAttirail(f)).toBe(2 + Math.ceil(13 / 2) + 4);
    f.culture = 'elfe'; expect(chargeAttirail(f)).toBe(2 + 13 + 4);
  });
});

describe('fiches et liste', () => {
  it('nettoie une fiche abîmée', () => {
    expect(nettoyerFiche(null)).toBeNull(); expect(nettoyerFiche({ nom: 'x' })).toBeNull(); // sans identifiant
    const f = nettoyerFiche({ id: 'a', nom: 5, attributs: { corps: 99, coeur: 'x' }, competences: { chant: { rang: 12, favorite: true } }, armes: 'non', combat: { arcs: -3 } });
    expect(f?.nom).toBe('Sans nom'); expect(f?.attributs.corps).toBe(20); expect(f?.attributs.coeur).toBe(0);
    expect(f?.competences.chant).toEqual({ rang: 6, favorite: true }); expect(f?.combat.arcs).toBe(0); expect(f?.armes).toHaveLength(5);
  });
  it('rend identique une fiche propre (aller-retour JSON)', () => {
    const f = ficheVierge('x', 'Aranwen', 7); f.attributs.corps = 6; f.competences.chasse = { rang: 3, favorite: true }; f.notes = 'cicatrice'; f.chargeManuelle = '9';
    expect(nettoyerFiche(JSON.parse(JSON.stringify(f)))).toEqual(f);
  });
  it('convertit l’ancien identifiant de culture en nom', () => { expect(nettoyerFiche({ id: 'a', culture: 'rodeur' })?.culture).toBe('Rôdeurs du Nord'); });
  it('ajoute, renomme, duplique, supprime', () => {
    let b = nettoyerPj(undefined); expect(b.fiches).toEqual([]);
    b = ajouterFiche(b, ficheVierge('a', 'Un', 1)); b = ajouterFiche(b, ficheVierge('b', 'Deux', 1));
    expect(b.fiches.map((x) => x.id)).toEqual(['b', 'a']); // la dernière en tête
    b = renommerFiche(b, 'a', '  Frodon ', 9); expect(b.fiches[1]?.nom).toBe('Frodon');
    b = renommerFiche(b, 'a', '   ', 9); expect(b.fiches[1]?.nom).toBe('Frodon'); // nom vide refusé
    b = dupliquerFiche(b, 'b', 'c', 10); expect(b.fiches.map((x) => x.id)).toEqual(['b', 'c', 'a']); expect(b.fiches[1]?.nom).toBe('Deux (copie)');
    const copie = b.fiches[1]; if (copie) { copie.attributs.corps = 7; } expect(b.fiches[0]?.attributs.corps).toBe(0); // copie indépendante
    b = remplacerFiche(b, { ...ficheVierge('a', 'Sam', 3) }); expect(b.fiches[2]?.nom).toBe('Sam');
    b = supprimerFiche(b, 'c'); expect(b.fiches.map((x) => x.id)).toEqual(['b', 'a']);
  });
  it('ignore les doublons à la lecture', () => { expect(nettoyerPj({ fiches: [{ id: 'a' }, { id: 'a' }, 3] }).fiches).toHaveLength(1); });
});
