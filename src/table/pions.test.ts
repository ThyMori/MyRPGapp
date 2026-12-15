// Tests des pions de la table : création, réglages, fichier, plafond.
import { describe, expect, it } from 'vitest';
import { MAX_PIONS, PION_COULEURS, tableNeuve, type ObjetTable, type Pion } from './model';
import { PION_MAX, PION_MIN, PION_TAILLE, creerPion, etiquetteSure, initiale, modifierPion, pionsDe, prochaineCouleur, prochainNumero, tailleApresTirage } from './pions';
import { sanitizeObjet, sanitizeTable } from './sanitize';
import { exporterTable, importerTable } from './fichier';
import { deplacer, dupliquerObjet } from './objets';

describe('pions', () => {
  it('crée un pion centré, carré, au-dessus de tout, numéroté 1', () => {
    const p = creerPion([], 100, 100, {}, 'p1')!;
    expect(p).toMatchObject({ id: 'p1', type: 'pion', x: 100 - PION_TAILLE / 2, y: 100 - PION_TAILLE / 2, w: PION_TAILLE, h: PION_TAILLE, forme: 'rond', etiquette: '1', z: 1 });
  });

  it('numérote sans doublon et fait tourner les couleurs', () => {
    const a = creerPion([], 0, 0, {}, 'a')!;
    const b = creerPion([a], 0, 0, {}, 'b')!;
    expect(b.etiquette).toBe('2');
    expect(b.couleur).not.toBe(a.couleur);
    expect(prochainNumero([{ ...a, etiquette: '2' }])).toBe('1');
    expect(prochaineCouleur([])).toBe(PION_COULEURS[0]);
  });

  it('tire l\'initiale d\'un nom', () => {
    expect(initiale('  élodie')).toBe('É');
    expect(initiale('…')).toBe('');
    expect(etiquetteSure('  ABCDE ')).toBe('ABC');
  });

  it('change couleur, forme, étiquette, lien et taille, avec bornes', () => {
    const p = creerPion([], 0, 0, {}, 'p')!;
    let o: ObjetTable[] = modifierPion([p], 'p', { couleur: 'bleu', forme: 'hexagone', etiquette: 'Zoé!', nom: ' Zoé ', lien: { jeu: 'brp', persoId: 'x' }, taille: 5000 });
    expect(o[0]).toMatchObject({ couleur: 'bleu', forme: 'hexagone', etiquette: 'Zoé', nom: 'Zoé', lien: { jeu: 'brp', persoId: 'x' }, w: PION_MAX, h: PION_MAX });
    o = modifierPion(o, 'p', { lien: null, taille: 1 });
    expect((o[0] as Pion).lien).toBeUndefined();
    expect(o[0].w).toBe(PION_MIN);
  });

  it('reste carré en tirant le coin', () => {
    const p = creerPion([], 0, 0, {}, 'p')!;
    expect(tailleApresTirage(p, 10, 2)).toBe(PION_TAILLE + 10);
    expect(tailleApresTirage(p, 1, -20)).toBe(PION_TAILLE - 20);
  });

  it('se déplace et se duplique comme les autres objets', () => {
    const p = creerPion([], 0, 0, {}, 'p')!;
    expect(deplacer([p], 'p', 10, 5)[0]).toMatchObject({ x: p.x + 10, y: p.y + 5 });
    expect(dupliquerObjet([p], 'p', 'q')).toMatchObject({ id: 'q', type: 'pion' });
  });

  it('refuse un pion de trop', () => {
    const tous: ObjetTable[] = [];
    for (let i = 0; i < MAX_PIONS; i++) tous.push(creerPion(tous, 0, 0, {}, `p${i}`)!);
    expect(creerPion(tous, 0, 0)).toBeNull();
    expect(pionsDe(tous)).toHaveLength(MAX_PIONS);
  });

  it('remet en ordre un pion abîmé', () => {
    const o = sanitizeObjet({ id: 'z', type: 'pion', x: 1, y: 2, w: 9999, h: 3, couleur: 'rose', forme: 'étoile', etiquette: 'ABCDEFG', nom: 42, lien: { jeu: 'zzz', persoId: 'a' } }) as Pion;
    expect(o).toMatchObject({ type: 'pion', couleur: 'rouge', forme: 'rond', etiquette: 'ABC', nom: '', w: PION_MAX, h: PION_MAX });
    expect(o.lien).toBeUndefined();
  });

  it('survit à l\'export et à l\'import', () => {
    const p = creerPion([], 40, 40, { couleur: 'vert', forme: 'carre', nom: 'Aldo', lien: { jeu: 'tor', persoId: 'f1' } }, 'p')!;
    const t = { ...tableNeuve('T', 1, 't'), objets: [p] };
    const relu = sanitizeTable(JSON.parse(JSON.stringify(t)))!;
    expect(relu.objets[0]).toEqual(p);
    expect(typeof exporterTable).toBe('function');
    expect(typeof importerTable).toBe('function');
  });
});
