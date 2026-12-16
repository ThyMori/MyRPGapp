// Tests de la grille d'hexagones d'une carte.
import { describe, expect, it } from 'vitest'; // outils de test
import type { GrilleCarte } from './grilleCarte'; // type
import { cheminHexagones, cycle, glisserGrille, periodes, redimensionnerGrille, echelleTexte, grilleDefaut, largeurCarte, modifierGrille, nettoyerGrille } from './grilleCarte'; // fonctions testées

describe('grilleCarte', () => {
  it('nettoie une grille abîmée', () => {
    expect(nettoyerGrille(null)).toEqual(grilleDefaut()); // rien : départ
    const g = nettoyerGrille({ actif: 'oui', orientation: 'xx', taille: 99, echelle: -3, unite: 'lieue', dx: 5, dy: NaN, couleur: 'rouge', opacite: 0, epaisseur: 100 }); // tout faux
    expect(g.actif).toBe(false); // seulement true allume
    expect(g.orientation).toBe('ns'); // repli
    expect(g.taille).toBe(0.5); // borné
    expect(g.echelle).toBe(0.001); // borné
    expect(g.unite).toBe('km'); // repli
    expect(g.dx).toBe(0); // 5 boucle sur 0
    expect(g.dy).toBe(0); // repli
    expect(g.couleur).toBe('#ffffff'); // repli
    expect(g.opacite).toBe(0.05); // borné
    expect(g.epaisseur).toBe(6); // borné
  });
  it('garde une grille valide telle quelle', () => {
    const g = { ...grilleDefaut(), actif: true, orientation: 'eo' as const, unite: 'mi' as const, couleur: '#AA00ff' }; // valide
    expect(nettoyerGrille(JSON.parse(JSON.stringify(g)))).toEqual({ ...g, couleur: '#aa00ff' }); // aller-retour JSON
  });
  it('modifie quelques champs', () => {
    const g = modifierGrille(grilleDefaut(), { actif: true, echelle: 6, unite: 'm' }); // changements
    expect(g.actif).toBe(true); // allumée
    expect(echelleTexte(g)).toBe('1 hexagone = 6 m'); // texte
    expect(g.taille).toBe(0.1); // le reste est gardé
  });
  it('donne la largeur de la carte', () => {
    expect(largeurCarte({ ...grilleDefaut(), taille: 0.1, echelle: 10, unite: 'km' })).toBe('100 km'); // 10 hexagones de large
  });
  it("trace des hexagones dans les deux orientations", () => {
    for (const o of ['ns', 'eo'] as const) {
      const d = cheminHexagones(1.5, { ...grilleDefaut(), orientation: o }); // tracé
      expect(d.startsWith('M')).toBe(true); // commence
      expect((d.match(/Z/g) ?? []).length).toBeGreaterThan(20); // beaucoup d'hexagones
      expect(d).not.toMatch(/NaN/); // aucune valeur invalide
    }
    expect(cheminHexagones(NaN, grilleDefaut())).not.toMatch(/NaN/); // ratio absurde
  });
  it('boucle les décalages', () => {
    expect(cycle(-0.25)).toBe(0.75); // négatif
    expect(cycle(1.25)).toBe(0.25); // au-delà de 1
    expect(cycle(NaN)).toBe(0); // absurde
  });
  it('autorise de très petits hexagones', () => {
    expect(nettoyerGrille({ taille: 0.005 }).taille).toBe(0.005); // plus petit qu'avant
    expect(nettoyerGrille({ taille: 0.0001 }).taille).toBe(0.004); // plancher
    expect(cheminHexagones(1.5, { ...grilleDefaut(), taille: 0.004 })).not.toMatch(/NaN/); // se dessine
  });
  it('glisse et redimensionne en gardant un point fixe', () => {
    const g = { ...grilleDefaut(), actif: true, taille: 0.1 }; // départ
    const { px } = periodes(g); // période
    expect(glisserGrille(g, px / 4, 0).dx).toBeCloseTo(0.25, 5); // un quart de période
    const h = redimensionnerGrille(g, 2, 0.3, 0.2); // taille doublée autour d'un point
    expect(h.taille).toBeCloseTo(0.2, 6); // doublée
    expect(h.echelle).toBe(g.echelle); // l'échelle (km par hexagone) ne change pas
    // le point (0.3, 0.2) reste au même endroit dans le motif
    const pos = (x: GrilleCarte, cx: number, cy: number, axe: 'x' | 'y'): number => { const c = axe === 'x' ? cx : cy; const p = periodes(x); const o = axe === 'x' ? x.dx * p.px - p.px : x.dy * p.py - p.py; const per = axe === 'x' ? p.px : p.py; const u = (c - o) / per; const f = u - Math.floor(u + 1e-6); return f; }; // fraction dans le motif
    expect(pos(h, 0.3, 0.2, 'x')).toBeCloseTo(pos(g, 0.3, 0.2, 'x'), 4); // fixe en x
    expect(pos(h, 0.3, 0.2, 'y')).toBeCloseTo(pos(g, 0.3, 0.2, 'y'), 4); // fixe en y
  });
  it('décale la grille', () => {
    const a = cheminHexagones(1, grilleDefaut()); // sans décalage
    const b = cheminHexagones(1, { ...grilleDefaut(), dx: 0.5, dy: 0.5 }); // décalée
    expect(a).not.toBe(b); // différent
  });
});
