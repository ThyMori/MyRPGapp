// Tests de la mesure de distances.
import { describe, expect, it } from 'vitest'; // outils de test
import { grilleDefaut, modifierGrille } from './grilleCarte'; // grille
import { ajouterPoint, cumuls, distanceTexte, echelleDefinie, longueurEnTexte, longueurTotale, longueursSegments, MAX_POINTS, retirerDernier, unitesParLargeur } from './mesure'; // testé

describe('mesure', () => {
  const g = modifierGrille(grilleDefaut(), { actif: true, taille: 0.1, echelle: 10, unite: 'km' }); // 1 hexagone = 10 km = 0,1 largeur → largeur = 100 km
  it("n'est possible qu'avec une échelle définie", () => {
    expect(echelleDefinie(undefined)).toBe(false); // pas de grille
    expect(echelleDefinie(grilleDefaut())).toBe(false); // éteinte
    expect(echelleDefinie(g)).toBe(true); // allumée
  });
  it("convertit en distance réelle", () => {
    expect(unitesParLargeur(g)).toBeCloseTo(100); // 100 km de large
    expect(longueurEnTexte(0.5, g)).toBe('50 km'); // demi-largeur
  });
  it('mesure une ligne brisée et ses cumuls', () => {
    const pts = [{ x: 0, y: 0 }, { x: 0.3, y: 0 }, { x: 0.3, y: 0.4 }]; // 0,3 puis 0,4
    expect(longueursSegments(pts)).toEqual([0.3, 0.4]); // segments
    expect(longueurTotale(pts)).toBeCloseTo(0.7); // total
    expect(cumuls(pts)[2]).toBeCloseTo(0.7); // cumul final
    expect(longueurTotale([{ x: 0, y: 0 }])).toBe(0); // un seul point
    expect(longueurTotale([{ x: 0, y: 0 }, { x: 0.3, y: 0.4 }])).toBeCloseTo(0.5); // ligne droite diagonale
  });
  it('écrit les distances', () => {
    expect(distanceTexte(0.5, 'km')).toBe('500 m'); // sous 1 km
    expect(distanceTexte(12.34, 'km')).toBe('12,3 km'); // virgule
    expect(distanceTexte(25000, 'm')).toBe('25 km'); // grands mètres
    expect(distanceTexte(-1, 'km')).toBe('0 km'); // absurde
  });
  it('ajoute et retire des points', () => {
    let p = ajouterPoint([], { x: 0, y: 0 }); // un point
    p = ajouterPoint(p, { x: NaN, y: 0 }); // refusé
    expect(p).toHaveLength(1); // inchangé
    expect(retirerDernier(p)).toHaveLength(0); // retiré
    let beaucoup = p; // plafond
    for (let i = 0; i < MAX_POINTS + 5; i++) beaucoup = ajouterPoint(beaucoup, { x: i, y: 0 }); // trop
    expect(beaucoup).toHaveLength(MAX_POINTS); // plafonné
  });
});
