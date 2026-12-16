// Tests de la grille d'hexagones d'une carte.
import { describe, expect, it } from 'vitest'; // outils de test
import { cheminHexagones, echelleTexte, grilleDefaut, largeurCarte, modifierGrille, nettoyerGrille } from './grilleCarte'; // fonctions testées

describe('grilleCarte', () => {
  it('nettoie une grille abîmée', () => {
    expect(nettoyerGrille(null)).toEqual(grilleDefaut()); // rien : départ
    const g = nettoyerGrille({ actif: 'oui', orientation: 'xx', taille: 99, echelle: -3, unite: 'lieue', dx: 5, dy: NaN, couleur: 'rouge', opacite: 0, epaisseur: 100 }); // tout faux
    expect(g.actif).toBe(false); // seulement true allume
    expect(g.orientation).toBe('ns'); // repli
    expect(g.taille).toBe(0.5); // borné
    expect(g.echelle).toBe(0.001); // borné
    expect(g.unite).toBe('km'); // repli
    expect(g.dx).toBe(1); // borné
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
  it('décale la grille', () => {
    const a = cheminHexagones(1, grilleDefaut()); // sans décalage
    const b = cheminHexagones(1, { ...grilleDefaut(), dx: 0.5, dy: 0.5 }); // décalée
    expect(a).not.toBe(b); // différent
  });
});
