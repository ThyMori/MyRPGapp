import { describe, expect, it } from 'vitest'; // outils de test
import { BARRE_DES, MULTIPLICATEURS, TYPES_CHOIX, choixMultiple, etatDesDepart, desPhysiques, entier, faceEcrite, modifierChoix, nettoyerChoix, nettoyerEtatDes, nombreDeDes, resumer, tailleDe, tirer, typeLance, reglagesDepart, MAX_DES } from './des'; // fonctions testées
import { creerJet, nettoyerJets, placerDes, poserJet, rectJet, retirerJet } from './jets'; // jets

const suite = (...v: number[]) => { let i = 0; return () => v[i++ % v.length]; }; // hasard fixé

describe('dés', () => {
  it('borne le choix à 20 dés', () => {
    expect(nombreDeDes(nettoyerChoix({ d6: 50, d20: 3 }))).toBe(MAX_DES);
    let c = modifierChoix({}, 'd8', 3); c = modifierChoix(c, 'd8', -5);
    expect(c.d8).toBeUndefined();
  });
  it('applique les interrupteurs', () => {
    const r = { ...reglagesDepart(), anneau: true, runes: true };
    expect(typeLance('d12', r)).toBe('d12a'); expect(typeLance('d6', r)).toBe('d6s'); expect(typeLance('d20', r)).toBe('d20');
    expect(typeLance('d12', reglagesDepart())).toBe('d12');
  });
  it('tire dans les bornes et compte l\'Œil pour 0', () => {
    expect(entier(6, () => 0.9999)).toBe(5);
    const des = tirer({ d12: 2 }, { ...reglagesDepart(), anneau: true }, suite(10.5 / 12, 11.5 / 12));
    expect(des.map((d) => d.face)).toEqual([11, 12]); expect(des.map((d) => d.valeur)).toEqual([0, 12]);
  });
  it('le d100 donne deux dés physiques', () => {
    const p = desPhysiques([{ type: 'd100', valeur: 47, face: 47 }, { type: 'd100', valeur: 100, face: 100 }]);
    expect(p).toEqual([{ forme: 'dizaines', face: 4 }, { forme: 'unites', face: 7 }, { forme: 'dizaines', face: 0 }, { forme: 'unites', face: 0 }]);
    expect(faceEcrite(p[2])).toEqual({ texte: '00' });
  });
  it('écrit les faces spéciales', () => {
    expect(faceEcrite({ forme: 'd10', face: 10 })).toEqual({ texte: '0' });
    expect(faceEcrite({ forme: 'd6s', face: 6 })).toEqual({ glyphe: 'rune' });
    expect(faceEcrite({ forme: 'd12a', face: 11 })).toEqual({ glyphe: 'oeil' });
    expect(faceEcrite({ forme: 'd12a', face: 12 })).toEqual({ glyphe: 'gandalf' });
  });
  it('résume le jet', () => {
    const r = resumer([{ type: 'd6', valeur: 4, face: 4 }, { type: 'd6', valeur: 2, face: 2 }, { type: 'd12a', valeur: 0, face: 11 }]);
    expect(r.total).toBe(6); expect(r.lignes).toEqual(['2 D6 : 4 + 2 = 6', 'D12 Anneau : Œil']);
  });
  it('taille des dés', () => { expect(tailleDe('grand', 2800)).toBeGreaterThan(tailleDe('petit', 2800)); expect(tailleDe('moyen', NaN)).toBeGreaterThan(0); });
  it('nettoie l\'état', () => { expect(nettoyerEtatDes(null).reglages.matiere).toBe('resine'); expect(nettoyerEtatDes({ reglages: { couleur: 'x', anneau: true } }).reglages).toMatchObject({ couleur: 'noir', anneau: true }); });
});

describe('jets posés', () => {
  const des = [{ type: 'd6' as const, valeur: 3, face: 3 }, { type: 'd100' as const, valeur: 50, face: 50 }];
  it('place sans chevauchement', () => {
    const p = placerDes(7, 40, suite(0.5)); expect(p).toHaveLength(7);
    for (let i = 0; i < 7; i++) for (let j = i + 1; j < 7; j++) expect(Math.hypot(p[i].dx - p[j].dx, p[i].dy - p[j].dy)).toBeGreaterThan(40);
  });
  it('crée, pose et efface un jet entier', () => {
    const j = creerJet('a', { x: 5, y: 6 }, 40, 'bois', 'rouge', des, 3, 99, suite(0.3));
    expect(j.poses).toHaveLength(3); // d6 + deux d10
    const l = poserJet([], j); expect(retirerJet(l, 'a')).toEqual([]);
  });
  it('donne un rectangle qui contient les dés', () => {
    const j = creerJet('a', { x: 100, y: 100 }, 40, 'bois', 'rouge', des, 3, 99, suite(0.3)); const r = rectJet(j);
    for (const p of j.poses) { expect(100 + p.dx - 20).toBeGreaterThanOrEqual(r.x); expect(100 + p.dx + 20).toBeLessThanOrEqual(r.x + r.w); }
  });
  it('sérialise sans perte et répare le reste', () => {
    const j = creerJet('a', { x: 5, y: 6 }, 40, 'verre', 'or', des, 3, 99, suite(0.3));
    expect(nettoyerJets(JSON.parse(JSON.stringify([j])))).toEqual([j]);
    const casse = nettoyerJets([{ ...j, poses: [], matiere: 'x' }, { type: 'jet', id: 'b', des: [] }, { ...j, id: 'c', des: [{ type: 'd6', valeur: 9 }] }, 5]);
    expect(casse).toHaveLength(1); expect(casse[0].poses).toHaveLength(3); expect(casse[0].matiere).toBe('resine');
  });
});

describe('barre de dés', () => {
  it('propose tous les types, une fois chacun', () => {
    expect([...BARRE_DES].sort()).toEqual([...TYPES_CHOIX].sort());
  });
  it('range les dés par taille, du D2 au D100', () => {
    expect([...BARRE_DES]).toEqual(['d2', 'd4', 'd6', 'd8', 'd10', 'd12', 'd20', 'd100']);
  });
  it('les multiplicateurs sont croissants et tiennent dans le plafond', () => {
    expect(MULTIPLICATEURS.every((n, i) => i === 0 || n > MULTIPLICATEURS[i - 1])).toBe(true);
    expect(Math.max(...MULTIPLICATEURS)).toBeLessThanOrEqual(MAX_DES);
  });
  it('fabrique un choix multiple borné', () => {
    expect(choixMultiple('d6', 5)).toEqual({ d6: 5 });
    expect(choixMultiple('d20', 999)).toEqual({ d20: MAX_DES });
    expect(choixMultiple('d4', 0)).toEqual({ d4: 1 });
    expect(choixMultiple('d4', NaN)).toEqual({ d4: 1 });
  });
  it('garde l’état replié de la barre, faux par défaut', () => {
    expect(etatDesDepart().barreRepliee).toBe(false);
    expect(nettoyerEtatDes({ barreRepliee: true }).barreRepliee).toBe(true);
    expect(nettoyerEtatDes({ barreRepliee: 'oui' }).barreRepliee).toBe(false);
  });
});
