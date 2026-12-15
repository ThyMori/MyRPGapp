// Tests de l'encre de la table (traits, lissage, gomme, limites, fichier).
import { describe, expect, it } from 'vitest';
import { ajouterTrait, avecTraits, cheminLisse, creerEcriture, distanceSegment, gommer, largeurDeBase, largeurTrait, nouveauTrait, pointsTotal, pressionMoyenne, sanitizeTraits, simplifier, traitsDe } from './encre';
import { MAX_POINTS_ENCRE, MAX_TRAITS, type Carte, type Ecriture, type Trait } from './model';
import { sanitizeObjet, sanitizeTable } from './sanitize';
import { exporterTable, importerTable } from './fichier';
import { tableNeuve } from './model';

// Un trait de test.
const trait = (p: number[], o: Trait['o'] = 'stylo', k = 50): Trait => ({ o, c: 'noir', l: 3, k, p });

describe('simplifier', () => {
  it('garde les extrémités et retire les points alignés', () => {
    expect(simplifier([0, 0, 5, 0, 10, 0, 15, 0])).toEqual([0, 0, 15, 0]);
  });
  it('garde un coude', () => {
    expect(simplifier([0, 0, 10, 0, 10, 10])).toEqual([0, 0, 10, 0, 10, 10]);
  });
  it('laisse deux points ou moins tels quels', () => {
    expect(simplifier([1, 2, 3, 4])).toEqual([1, 2, 3, 4]);
    expect(simplifier([1, 2])).toEqual([1, 2]);
    expect(simplifier([])).toEqual([]);
  });
});

describe('nouveauTrait', () => {
  it('rend null sans point ou avec des valeurs absurdes', () => {
    expect(nouveauTrait('stylo', 'noir', 3, 50, [])).toBeNull();
    expect(nouveauTrait('stylo', 'noir', 3, 50, [NaN, NaN])).toBeNull();
  });
  it('un simple appui devient un trait de deux points identiques', () => {
    expect(nouveauTrait('stylo', 'rouge', 3, 50, [4, 5])?.p).toEqual([4, 5, 4, 5]);
  });
  it('borne la pression et arrondit au dixième', () => {
    const t = nouveauTrait('stylo', 'noir', 3, 500, [0.123, 0.987, 10.04, 10.06]);
    expect(t?.k).toBe(100);
    expect(t?.p).toEqual([0.1, 1, 10, 10.1]);
  });
  it('coupe un trait trop long', () => {
    const pts: number[] = [];
    for (let i = 0; i < 4000; i++) pts.push(i, i % 2 ? 30 : 0);
    expect((nouveauTrait('stylo', 'noir', 3, 50, pts)?.p.length ?? 0) / 2).toBeLessThanOrEqual(1500);
  });
});

describe('pression et largeur', () => {
  it('la souris (pression nulle) donne la pression neutre', () => {
    expect(pressionMoyenne([0, 0])).toBe(50);
    expect(pressionMoyenne([])).toBe(50);
  });
  it('moyenne des pressions du stylet', () => {
    expect(pressionMoyenne([0.2, 0.4])).toBe(30);
  });
  it('le stylo grossit avec la pression, le surligneur non', () => {
    expect(largeurTrait(trait([0, 0], 'stylo', 100))).toBeGreaterThan(largeurTrait(trait([0, 0], 'stylo', 10)));
    expect(largeurTrait(trait([0, 0], 'surligneur', 100))).toBe(largeurTrait(trait([0, 0], 'surligneur', 10)));
  });
  it('le surligneur est plus large et l\'échelle de la carte multiplie', () => {
    expect(largeurDeBase('surligneur', 1)).toBeGreaterThan(largeurDeBase('stylo', 1));
    expect(largeurDeBase('stylo', 1, 2)).toBe(largeurDeBase('stylo', 1) * 2);
  });
});

describe('cheminLisse', () => {
  it('vide, point, droite, courbe', () => {
    expect(cheminLisse([])).toBe('');
    expect(cheminLisse([1, 2])).toBe('M1 2h0.01');
    expect(cheminLisse([1, 2, 1, 2])).toBe('M1 2h0.01');
    expect(cheminLisse([0, 0, 4, 4])).toBe('M0 0L4 4');
    expect(cheminLisse([0, 0, 10, 0, 10, 10])).toBe('M0 0Q10 0 10 5L10 10');
  });
});

describe('gommer', () => {
  const a = trait([0, 0, 100, 0]);
  const b = trait([0, 50, 100, 50]);
  it('retire le trait touché seulement', () => {
    const r = gommer([a, b], 50, 2, 5);
    expect(r).toEqual([b]);
  });
  it('rend la même liste si rien n\'est touché', () => {
    const l = [a, b];
    expect(gommer(l, 50, 25, 5)).toBe(l);
  });
  it('touche un trait d\'un seul point', () => {
    expect(gommer([trait([10, 10])], 12, 10, 1).length).toBe(0);
  });
  it('distanceSegment', () => {
    expect(distanceSegment(5, 3, 0, 0, 10, 0)).toBe(3);
    expect(distanceSegment(-4, 3, 0, 0, 10, 0)).toBe(5);
    expect(distanceSegment(1, 1, 2, 2, 2, 2)).toBeCloseTo(Math.SQRT2);
  });
});

describe('limites', () => {
  it('refuse un trait de plus au-delà du nombre de traits', () => {
    const plein = Array.from({ length: MAX_TRAITS }, () => trait([0, 0, 1, 1]));
    expect(ajouterTrait(plein, trait([0, 0, 1, 1]))).toBeNull();
    expect(ajouterTrait(plein.slice(1), trait([0, 0, 1, 1]))).not.toBeNull();
  });
  it('refuse un trait qui dépasse le total de points', () => {
    const gros = trait(new Array(1500 * 2).fill(1));
    const traits = Array.from({ length: Math.floor(MAX_POINTS_ENCRE / 1500) }, () => gros);
    expect(pointsTotal(traits)).toBeLessThanOrEqual(MAX_POINTS_ENCRE);
    expect(ajouterTrait(traits, gros)).toBeNull();
  });
});

describe('objets avec encre', () => {
  it('creerEcriture et avecTraits / traitsDe', () => {
    const e = creerEcriture([], 0, 0, 'e1');
    expect(e.type).toBe('ecriture');
    const t = trait([0, 0, 5, 5]);
    const objets = avecTraits([e], 'e1', [t]);
    expect(traitsDe(objets[0])).toEqual([t]);
    expect(traitsDe(undefined)).toEqual([]);
  });
  it('une carte garde son encre dans `encre`, et le champ disparaît à vide', () => {
    const c: Carte = { id: 'c', type: 'carte', x: 0, y: 0, w: 100, h: 100, z: 1, imageId: '', nom: '', ratio: 1, pins: [] };
    const avec = avecTraits([c], 'c', [trait([1, 1, 2, 2])]);
    expect((avec[0] as Carte).encre?.length).toBe(1);
    const sans = avecTraits(avec, 'c', []);
    expect('encre' in sans[0]).toBe(false);
  });
  it('une note n\'a pas d\'encre', () => {
    const n = { id: 'n', type: 'sticky' as const, x: 0, y: 0, w: 100, h: 100, z: 1, texte: '', couleur: 'jaune' as const };
    expect(avecTraits([n], 'n', [trait([0, 0, 1, 1])])[0]).toBe(n);
  });
});

describe('sanitize et fichier', () => {
  it('écarte les traits abîmés et corrige outil, couleur, largeur', () => {
    const r = sanitizeTraits([null, { p: 'x' }, { p: [1] }, { o: 'feutre', c: 'mauve', l: -4, k: 999, p: [1, 2, 3, 4, 5] }]);
    expect(r).toEqual([{ o: 'stylo', c: 'noir', l: 0.1, k: 100, p: [1, 2, 3, 4] }]);
    expect(sanitizeTraits('abc')).toEqual([]);
  });
  it('relit une écriture et une carte avec encre', () => {
    const e = sanitizeObjet({ id: 'e', type: 'ecriture', x: 1, y: 2, w: 300, h: 200, z: 3, traits: [trait([0, 0, 9, 9])] }) as Ecriture;
    expect(e.type).toBe('ecriture');
    expect(e.traits.length).toBe(1);
    const c = sanitizeObjet({ id: 'c', type: 'carte', ratio: 1, w: 600, pins: [], encre: [trait([0, 0, 9, 9])] }) as Carte;
    expect(c.encre?.length).toBe(1);
    const c2 = sanitizeObjet({ id: 'c2', type: 'carte', ratio: 1, w: 600, pins: [], encre: [] }) as Carte;
    expect('encre' in c2).toBe(false);
  });
  it('l\'encre fait l\'aller-retour export / import', () => {
    const t = tableNeuve('Encre', 1000, 't');
    t.objets = [{ ...creerEcriture([], 0, 0, 'e'), traits: [trait([0, 0, 50, 50, 60, 20], 'surligneur', 80)] }];
    const lu = importerTable(exporterTable(t, 2000), 3000);
    expect(lu.ok).toBe(true);
    if (lu.ok) expect(lu.table.objets).toEqual(t.objets);
  });
  it('une table avec écriture passe par sanitizeTable', () => {
    const t = sanitizeTable({ id: 't', nom: 'x', objets: [{ id: 'e', type: 'ecriture', traits: [trait([0, 0, 1, 1])] }] });
    expect(t?.objets[0].type).toBe('ecriture');
  });
});
