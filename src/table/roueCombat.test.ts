// Tests de la roue de combat : placement et traits.
import { describe, expect, it } from 'vitest';
import { creerCombat, definirPosition, definirAttaque, desengager, engager, phaseSuivante } from './combat';
import { ROUE_H, ROUE_L, placerRoue, traitsRoue } from './roueCombat';

let n = 0; const id = (): string => `c${++n}`;
const base = () => creerCombat([{ genre: 'pj', ref: 'a', nom: 'A' }, { genre: 'pj', ref: 'b', nom: 'B' }, { genre: 'adversaire', ref: 'x', nom: 'X' }, { genre: 'adversaire', ref: 'y', nom: 'Y' }], id, 0);

describe('roue de combat', () => {
  it('place tout le monde dans le dessin, sans superposer deux points', () => {
    let c = phaseSuivante(base());
    c = definirPosition(c, c.combattants[0].id, 'avancee'); c = definirPosition(c, c.combattants[1].id, 'arriere');
    const pts = placerRoue(c);
    expect(pts).toHaveLength(4);
    for (const p of pts) { expect(p.x).toBeGreaterThan(0); expect(p.x).toBeLessThan(ROUE_L); expect(p.y).toBeGreaterThan(0); expect(p.y).toBeLessThan(ROUE_H); }
    expect(new Set(pts.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`)).size).toBe(4);
    expect(placerRoue(base())).toHaveLength(4); // aux volées aussi
  });
  it('sépare engagement et attaque : on n\'attaque que parmi ses engagés', () => {
    let c = base(); const [a, , x, y] = c.combattants.map((k) => k.id);
    c = engager(c, a, x); c = engager(c, a, y);
    c = definirAttaque(c, a, 0, { cible: x });
    expect(c.combattants[0].attaques[0].cible).toBe(x);
    c = definirAttaque(c, c.combattants[1].id, 0, { cible: x }); // B n'est engagé contre personne
    expect(c.combattants[1].attaques[0].cible).toBeNull();
    const t = traitsRoue(c);
    expect(t.filter((k) => k.genre === 'engagement')).toHaveLength(2);
    expect(t.filter((k) => k.genre === 'attaque')).toEqual([{ de: a, vers: x, genre: 'attaque', faite: false }]);
    c = desengager(c, a, x); expect(c.combattants[0].attaques[0].cible).toBeNull();
  });
  it('permet plusieurs attaques par round', () => {
    let c = base(); const [a, , x, y] = c.combattants.map((k) => k.id);
    c = engager(c, x, a); c = engager(c, y, a);
    c = definirAttaque(c, x, 0, { cible: a }); c = definirAttaque(c, x, 1, { cible: a, arme: 'Griffes' });
    expect(c.combattants[2].attaques.map((k) => k.arme)).toEqual(['mains-nues', 'Griffes']);
  });
});
