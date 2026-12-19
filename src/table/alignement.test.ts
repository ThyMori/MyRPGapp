// Tests de l'alignement et du rangement (boîtes pures).
import { describe, expect, it } from 'vitest';
import { caler, cible, colonnesDefaut, englobante, grille, repartir, uniformiser, type Rect4 } from './alignement';

const A: Rect4 = { id: 'a', x: 0, y: 0, w: 100, h: 50 };
const B: Rect4 = { id: 'b', x: 300, y: 40, w: 200, h: 100 };
const C: Rect4 = { id: 'c', x: 120, y: 200, w: 50, h: 25 };

describe('englobante et caler', () => {
  it('entoure le groupe', () => {
    expect(englobante([A, B, C])).toEqual({ x: 0, y: 0, w: 500, h: 225 });
    expect(englobante([])).toBeNull();
  });
  it('cale sur les côtés', () => {
    expect(caler([A, B, C], 'gauche').map((b) => b.x)).toEqual([0, 0, 0]);
    expect(caler([A, B, C], 'droite').map((b) => b.x + b.w)).toEqual([500, 500, 500]);
    expect(caler([A, B, C], 'haut').map((b) => b.y)).toEqual([0, 0, 0]);
    expect(caler([A, B, C], 'bas').map((b) => b.y + b.h)).toEqual([225, 225, 225]);
  });
  it('centre sur le milieu du groupe', () => {
    expect(caler([A, B, C], 'centreH').map((b) => b.x + b.w / 2)).toEqual([250, 250, 250]);
    expect(caler([A, B, C], 'centreV').map((b) => b.y + b.h / 2)).toEqual([112.5, 112.5, 112.5]);
  });
  it('ne change pas les tailles ni les originaux', () => {
    const r = caler([A, B], 'gauche'); expect(r[1].w).toBe(200); expect(B.x).toBe(300);
  });
});

describe('répartir', () => {
  it('espace égal, extrémités fixes, ordre d\'origine gardé', () => {
    const r = repartir([B, A, C], 'h'); // B, A, C dans le désordre : A(0-100) C(120-170) B(300-500)
    const a = r[1], c = r[2], b = r[0];
    expect(a.x).toBe(0); expect(b.x + b.w).toBe(500); // extrémités
    expect(c.x - (a.x + a.w)).toBeCloseTo(b.x - (c.x + c.w)); // espaces égaux
  });
  it('en vertical', () => {
    const r = repartir([A, B, C], 'v');
    expect(r[0].y).toBe(0); expect(r[2].y + r[2].h).toBe(225);
  });
  it('à deux, rien ne bouge', () => { expect(repartir([A, B], 'h')).toEqual([A, B]); });
});

describe('uniformiser', () => {
  it('même largeur que la plus grande, rapport gardé', () => {
    const r = uniformiser([A, B, C], 'largeur', 'plusGrande');
    expect(r.map((b) => b.w)).toEqual([200, 200, 200]);
    expect(r[0].h).toBe(100); expect(r[2].h).toBe(100);
  });
  it('plus petite et moyenne', () => {
    expect(uniformiser([A, B, C], 'largeur', 'plusPetite').map((b) => b.w)).toEqual([50, 50, 50]);
    expect(cible([A, B, C], 'largeur', 'moyenne')).toBeCloseTo(350 / 3);
  });
  it('même hauteur', () => {
    expect(uniformiser([A, B, C], 'hauteur', 'plusPetite').map((b) => b.h)).toEqual([25, 25, 25]);
  });
  it('même taille (surface) : 3 boîtes de même rapport deviennent identiques', () => {
    const r = uniformiser([{ ...A, id: '1' }, { ...A, id: '2', w: 200, h: 100 }, { ...A, id: '3', w: 50, h: 25 }], 'taille', 'moyenne');
    expect(new Set(r.map((b) => Math.round(b.w))).size).toBe(1);
  });
  it('le coin haut gauche ne bouge pas', () => {
    const r = uniformiser([A, B], 'largeur', 'plusGrande'); expect([r[1].x, r[1].y]).toEqual([300, 40]);
  });
  it('une boîte vide est laissée', () => {
    const vide = { id: 'v', x: 1, y: 1, w: 0, h: 0 }; expect(uniformiser([vide, A], 'largeur', 'plusGrande')[0]).toEqual(vide);
  });
});

describe('grille', () => {
  const bs: Rect4[] = [
    { id: '1', x: 500, y: 300, w: 100, h: 100 }, { id: '2', x: 0, y: 0, w: 100, h: 100 },
    { id: '3', x: 250, y: 10, w: 100, h: 100 }, { id: '4', x: 20, y: 320, w: 100, h: 100 },
  ];
  it('lit de haut en bas puis de gauche à droite', () => {
    const r = grille(bs, 2, 10); const p = (id: string): Rect4 => r.find((b) => b.id === id) as Rect4;
    expect([p('2').x, p('2').y]).toEqual([0, 0]); expect([p('3').x, p('3').y]).toEqual([110, 0]);
    expect([p('4').x, p('4').y]).toEqual([0, 110]); expect([p('1').x, p('1').y]).toEqual([110, 110]);
  });
  it('colonnes absurdes bornées, ordre d\'origine gardé', () => {
    expect(grille(bs, 99, 0).map((b) => b.id)).toEqual(['1', '2', '3', '4']);
    expect(grille(bs, NaN, 0)).toHaveLength(4);
  });
  it('centre une petite boîte dans sa case', () => {
    const r = grille([{ id: 'g', x: 0, y: 0, w: 100, h: 100 }, { id: 'p', x: 200, y: 0, w: 50, h: 50 }], 1, 0);
    expect(r.find((b) => b.id === 'p')).toMatchObject({ x: 25 });
  });
  it('colonnes par défaut', () => { expect([1, 2, 3, 4, 5, 9, 10].map(colonnesDefaut)).toEqual([1, 2, 2, 2, 3, 3, 4]); });
});
